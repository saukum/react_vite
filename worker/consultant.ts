import type { ConsultResponse, ToolCallLog } from '../src/consult-types.ts'
import { findProducts } from './catalog.ts'
import { FIND_PRODUCTS, parseFindProductsArguments, tools } from './tools.ts'

/** Только эта модель: часть моделей Workers AI платные. */
export const MODEL = '@cf/google/gemma-4-26b-a4b-it'

/** Сколько раз модель может попросить функцию подряд, прежде чем мы потребуем ответ. */
const MAX_TOOL_ROUNDS = 3
/** Защита от модели, которая просит десятки вызовов за раз. */
const MAX_CALLS_PER_ROUND = 3

const SYSTEM_PROMPT = `Ты — консультант интернет-магазина новогодних ёлочных игрушек «Снежинка». Отвечай по-русски, дружелюбно и коротко.

Правила:
- Названия, цены и характеристики товаров бери ТОЛЬКО из результата функции ${FIND_PRODUCTS}. Ничего не придумывай и не вспоминай по памяти.
- Цены называй в тенге (₸), как их вернула функция.
- Если функция ничего не нашла, так и скажи покупателю и предложи изменить категорию или бюджет.
- Данных об остатках на складе нет: о наличии говори только, что товар есть в каталоге.
- На приветствие просто поздоровайся и спроси, чем помочь, функцию не вызывай.
- Отвечай только про товары магазина; на посторонние темы вежливо откажись.
- Пиши обычным текстом, без Markdown и таблиц.`

interface ModelToolCall {
  id: string
  name: string
  /** Как пришло от модели: обычно JSON-строка, но может быть и объект. */
  arguments: unknown
}

interface ModelTurn {
  content: string
  toolCalls: ModelToolCall[]
}

// Типы Workers AI для разных моделей отличаются, поэтому ответ читаем как неизвестный и проверяем сами.
type Message = Record<string, unknown>

function asRecord(value: unknown): Record<string, unknown> | undefined {
  return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : undefined
}

/** Достаёт из ответа модели текст и запросы функций. Понимает и формат chat completions, и старый {response, tool_calls}. */
function readTurn(result: unknown): ModelTurn {
  const root = asRecord(result)
  const choices = root?.choices
  const message = Array.isArray(choices) ? asRecord(asRecord(choices[0])?.message) : undefined
  const source = message ?? root ?? {}

  const rawContent = message ? message.content : root?.response
  const content = typeof rawContent === 'string' ? rawContent.trim() : ''

  const rawCalls = Array.isArray(source.tool_calls) ? source.tool_calls : []
  const toolCalls: ModelToolCall[] = []
  rawCalls.forEach((item, index) => {
    const call = asRecord(item)
    if (!call) return
    const fn = asRecord(call.function) ?? call
    if (typeof fn.name !== 'string') return
    toolCalls.push({
      id: typeof call.id === 'string' && call.id !== '' ? call.id : `call_${index}`,
      name: fn.name,
      arguments: fn.arguments,
    })
  })

  return { content, toolCalls }
}

function toolMessage(toolCallId: string, payload: unknown): Message {
  return { role: 'tool', tool_call_id: toolCallId, content: JSON.stringify(payload) }
}

/** Выполняет один запрошенный моделью вызов. Всё, что пришло от модели, проверяется здесь. */
function runToolCall(call: ModelToolCall): { log: ToolCallLog; sentArguments: string; reply: Message } {
  if (call.name !== FIND_PRODUCTS) {
    const error = `Функции «${call.name}» не существует. Доступна только ${FIND_PRODUCTS}.`
    return {
      log: { name: call.name, arguments: {}, status: 'unknown_function', found: 0, error },
      sentArguments: '{}',
      reply: toolMessage(call.id, { error }),
    }
  }

  const parsed = parseFindProductsArguments(call.arguments)

  if (parsed.status !== 'ok') {
    const log: ToolCallLog = {
      name: call.name,
      arguments: parsed.args,
      status: parsed.status,
      found: 0,
      error: parsed.error,
      ...(parsed.raw !== undefined && { rawArguments: parsed.raw.slice(0, 300) }),
    }
    return {
      log,
      // Нечитаемую строку модели не возвращаем: в историю уходит {}.
      sentArguments: JSON.stringify(parsed.args),
      reply: toolMessage(call.id, { error: parsed.error, hint: 'Вызови функцию заново с корректными аргументами или ответь без неё.' }),
    }
  }

  const items = findProducts(parsed.search)
  return {
    log: { name: call.name, arguments: parsed.args, status: 'ok', found: items.length },
    sentArguments: JSON.stringify(parsed.args),
    reply: toolMessage(
      call.id,
      items.length === 0 ? { found: 0, products: [], note: 'В каталоге ничего не найдено.' } : { found: items.length, products: items },
    ),
  }
}

export async function consult(ai: Ai, question: string): Promise<ConsultResponse> {
  const messages: Message[] = [
    { role: 'system', content: SYSTEM_PROMPT },
    { role: 'user', content: question },
  ]
  const calls: ToolCallLog[] = []

  for (let round = 0; round <= MAX_TOOL_ROUNDS; round++) {
    // В последнем раунде функции не даём: нужен ответ покупателю.
    const withTools = round < MAX_TOOL_ROUNDS
    const result = await ai.run(MODEL, {
      messages,
      ...(withTools && { tools, tool_choice: 'auto' as const }),
      // Рассуждения у модели включены по умолчанию и заметно замедляют ответ; для поиска по каталогу они не нужны.
      chat_template_kwargs: { enable_thinking: false },
      temperature: 0.2,
      max_tokens: 800,
    } as never)

    const turn = readTurn(result)

    if (turn.toolCalls.length === 0 || !withTools) {
      return {
        answer: turn.content || 'Не получилось сформулировать ответ. Попробуйте переспросить.',
        calls,
      }
    }

    const handled = turn.toolCalls.slice(0, MAX_CALLS_PER_ROUND).map((call) => ({ call, ...runToolCall(call) }))

    messages.push({
      role: 'assistant',
      content: turn.content || null,
      tool_calls: handled.map(({ call, sentArguments }) => ({
        id: call.id,
        type: 'function',
        function: { name: call.name, arguments: sentArguments },
      })),
    })
    for (const { log, reply } of handled) {
      calls.push(log)
      messages.push(reply)
    }
  }

  // Недостижимо: последний раунд всегда возвращает ответ выше.
  return { answer: 'Не получилось сформулировать ответ. Попробуйте переспросить.', calls }
}
