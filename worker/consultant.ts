import type { ConsultResponse, ToolCallLog, ToolCallStatus } from '../src/consult-types.ts'
import { formatPrice, plural } from '../src/format.ts'
import { findProducts } from './catalog.ts'
import { calcDelivery } from './delivery.ts'
import { CALC_DELIVERY, FIND_PRODUCTS, parseCalcDeliveryArguments, parseFindProductsArguments, tools } from './tools.ts'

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
- Стоимость и сроки доставки бери ТОЛЬКО из результата функции ${CALC_DELIVERY}. Если покупатель не назвал город, спроси город и не угадывай. Как только город известен, сразу вызывай функцию: сумма заказа необязательна, её не требуй. Название города передавай как написал покупатель, даже если не уверен, что мы туда доставляем: список городов проверяет сама функция.
- Если вопрос и про товары, и про доставку, вызови обе функции.
- Если функция ничего не нашла или не знает город, так и скажи покупателю и предложи изменить категорию или бюджет.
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

interface HandledCall {
  log: ToolCallLog
  /** Аргументы, которые уходят обратно модели в истории. Нечитаемую строку не возвращаем: там {}. */
  sentArguments: string
  reply: Message
}

/** Ответ на вызов, который не удалось выполнить: модель получает ошибку, журнал — запись с ошибкой. */
function failed(call: ModelToolCall, status: ToolCallStatus, args: Record<string, unknown>, error: string, raw?: string): HandledCall {
  return {
    log: {
      name: call.name,
      arguments: args,
      status,
      result: `ошибка: ${error}`,
      error,
      ...(raw !== undefined && { rawArguments: raw.slice(0, 300) }),
    },
    sentArguments: JSON.stringify(args),
    reply: toolMessage(call.id, { error, hint: 'Вызови функцию заново с корректными аргументами или ответь без неё.' }),
  }
}

function findProductsCall(call: ModelToolCall): HandledCall {
  const parsed = parseFindProductsArguments(call.arguments)
  if (parsed.status !== 'ok') return failed(call, parsed.status, parsed.args, parsed.error, parsed.raw)

  const items = findProducts(parsed.value)
  return {
    log: {
      name: call.name,
      arguments: parsed.args,
      status: 'ok',
      result: `код вернул ${items.length} ${plural(items.length, ['товар', 'товара', 'товаров'])}`,
    },
    sentArguments: JSON.stringify(parsed.args),
    reply: toolMessage(
      call.id,
      items.length === 0 ? { found: 0, products: [], note: 'В каталоге ничего не найдено.' } : { found: items.length, products: items },
    ),
  }
}

function calcDeliveryCall(call: ModelToolCall): HandledCall {
  const parsed = parseCalcDeliveryArguments(call.arguments)
  if (parsed.status !== 'ok') return failed(call, parsed.status, parsed.args, parsed.error, parsed.raw)

  const quote = calcDelivery(parsed.value.city, parsed.value.orderSum)
  if (!quote) {
    return failed(
      call,
      'bad_args',
      parsed.args,
      `Город «${parsed.value.city.slice(0, 60)}» не найден в списке доставки. Уточни название города у покупателя.`,
    )
  }
  return {
    log: {
      name: call.name,
      arguments: parsed.args,
      status: 'ok',
      result: `код вернул: ${quote.city} — ${quote.free ? 'бесплатно' : formatPrice(quote.price_kzt)}, ${quote.time}`,
    },
    sentArguments: JSON.stringify(parsed.args),
    reply: toolMessage(call.id, quote),
  }
}

/** Выполняет один запрошенный моделью вызов. Всё, что пришло от модели, проверяется здесь. */
function runToolCall(call: ModelToolCall): HandledCall {
  switch (call.name) {
    case FIND_PRODUCTS:
      return findProductsCall(call)
    case CALC_DELIVERY:
      return calcDeliveryCall(call)
    default:
      return failed(call, 'unknown_function', {}, `Функции «${call.name.slice(0, 60)}» не существует. Доступны: ${FIND_PRODUCTS}, ${CALC_DELIVERY}.`)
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
