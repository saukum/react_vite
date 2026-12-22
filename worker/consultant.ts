import type { ChatTurn, ConsultResponse, OrderDraft, ToolCallLog, ToolCallStatus } from '../src/consult-types.ts'
import { formatPrice, plural } from '../src/format.ts'
import { findProducts } from './catalog.ts'
import { calcDelivery } from './delivery.ts'
import { buildDraft } from './orders.ts'
import {
  CALC_DELIVERY,
  FIND_PRODUCTS,
  PREPARE_ORDER,
  parseCalcDeliveryArguments,
  parseFindProductsArguments,
  parsePrepareOrderArguments,
  tools,
} from './tools.ts'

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
- Когда покупатель хочет заказать или купить, вызывай ${PREPARE_ORDER}. Названия бери точно из результата ${FIND_PRODUCTS}, количество — как назвал покупатель; если количество не названо, спроси. Если покупатель назвал не товары, а критерии (бюджет, категорию, повод), сначала вызови ${FIND_PRODUCTS}, выбери подходящие товары и передай их в ${PREPARE_ORDER}. Цены и сумму в ${PREPARE_ORDER} не передавай: их считает код.
- ${PREPARE_ORDER} только готовит черновик. Заказ в корзину кладёт сам покупатель кнопкой «В корзину» под твоим ответом на сайте, а оформляет потом в корзине; функций корзины и оформления у тебя нет. Никогда не говори, что заказ оформлен, принят, создан, отправлен или что товары уже в корзине. Скажи только, что черновик готов, назови сумму из результата функции и попроси проверить его и нажать «В корзину» или «Отменить».
- Если ${PREPARE_ORDER} вернула ошибку, черновика нет: объясни покупателю, что не так, и уточни название или количество (количество — целое число от 1 до 20).
- Если функция ничего не нашла или не знает город, так и скажи покупателю и предложи изменить категорию или бюджет.
- Данных об остатках на складе нет: о наличии говори только, что товар есть в каталоге.
- На приветствие просто поздоровайся и спроси, чем помочь, функцию не вызывай.
- Отвечай только про товары магазина; на посторонние темы вежливо откажись.
- Пиши обычным текстом, без Markdown и таблиц.

Память разговора:
- Перед новым вопросом идут прошлые реплики этого разговора. Учитывай их: «а подешевле», «этот», «первый», «туда», «ещё два» относятся к тому, о чём вы уже говорили; город, бюджет и выбор покупателя из прошлых реплик спрашивать заново не нужно.
- В истории видны и прошлые вызовы функций с результатами. Но на новый вопрос о другом городе, другом бюджете или другой категории вызывай функцию заново, даже если уже вызывал её раньше: цены и сроки для нового вопроса из прошлых ответов не переписывай и не угадывай.`

const DRAFT_FALLBACK = 'Не получилось подготовить черновик заказа. Назовите, пожалуйста, товары и количество ещё раз.'

/** Служебная подсказка модели, которая написала про черновик, не вызвав prepare_order. Покупатель её не видит. */
const DRAFT_CORRECTION =
  'Служебное сообщение магазина (покупатель его не видит, не упоминай его и не извиняйся): в твоём прошлом ответе сказано, что черновик заказа готов, но функцию prepare_order ты не вызывал, поэтому черновика нет. Сейчас же вызови prepare_order с товарами и количеством покупателя; если нужного товара нет в результатах поиска, сначала вызови find_products. Если не хватает данных, спроси их коротко и не упоминай черновик.'

/** Ответ говорит о готовом черновике. Если prepare_order при этом не вызывалась, черновика нет и текст выдуман. */
export function claimsDraft(text: string): boolean {
  return /черновик/i.test(text) && /(готов|подготов|собра|создан|корзин)/i.test(text)
}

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
export function readTurn(result: unknown): ModelTurn {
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
  /** Черновик заказа, если вызов был prepare_order и проверка прошла. */
  draft?: OrderDraft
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

/** Только готовит черновик. Ничего не создаётся: товары в корзину кладёт покупатель кнопкой «В корзину» на сайте. */
function prepareOrderCall(call: ModelToolCall): HandledCall {
  const parsed = parsePrepareOrderArguments(call.arguments)
  if (parsed.status !== 'ok') return failed(call, parsed.status, parsed.args, parsed.error, parsed.raw)

  const built = buildDraft(parsed.value.items)
  if (!built.ok) return failed(call, 'bad_args', parsed.args, built.error)

  const { draft } = built
  const count = draft.lines.length
  return {
    log: {
      name: call.name,
      arguments: parsed.args,
      status: 'ok',
      result: `код подготовил черновик: ${count} ${plural(count, ['позиция', 'позиции', 'позиций'])}, ${formatPrice(draft.total_kzt)} (заказ не оформлен)`,
    },
    sentArguments: JSON.stringify(parsed.args),
    draft,
    reply: toolMessage(call.id, {
      status: 'draft_ready',
      order_created: false,
      items: draft.lines.map(({ name, quantity, price_kzt, total_kzt }) => ({ name, quantity, price_kzt, total_kzt })),
      total_kzt: draft.total_kzt,
      note: 'Черновик показан покупателю на сайте с кнопками «В корзину» и «Отменить». Заказ НЕ оформлен, товаров в корзине нет. Скажи, что черновик готов, и попроси покупателя проверить его и нажать «В корзину».',
    }),
  }
}

/** Выполняет один запрошенный моделью вызов. Всё, что пришло от модели, проверяется здесь. */
function runToolCall(call: ModelToolCall): HandledCall {
  switch (call.name) {
    case FIND_PRODUCTS:
      return findProductsCall(call)
    case CALC_DELIVERY:
      return calcDeliveryCall(call)
    case PREPARE_ORDER:
      return prepareOrderCall(call)
    default:
      return failed(
        call,
        'unknown_function',
        {},
        `Функции «${call.name.slice(0, 60)}» не существует. Доступны: ${FIND_PRODUCTS}, ${CALC_DELIVERY}, ${PREPARE_ORDER}.`,
      )
  }
}

/**
 * Прошлые реплики в том виде, как модель их видела бы в живом разговоре: вопрос, вызовы функций, их результаты, ответ.
 * Вызовы присылает сайт, поэтому они проходят ту же проверку, что и вызовы модели, а результаты считаются заново по каталогу.
 * Неудачные и неизвестные вызовы пропускаются.
 */
function historyMessages(history: ChatTurn[]): Message[] {
  const messages: Message[] = []
  history.forEach((turn, turnIndex) => {
    if (turn.role === 'user') {
      messages.push({ role: 'user', content: turn.content })
      return
    }
    const handled = (turn.calls ?? [])
      .slice(0, MAX_CALLS_PER_ROUND)
      .map((past, i) => {
        const call: ModelToolCall = { id: `history_${turnIndex}_${i}`, name: past.name, arguments: past.arguments }
        return { call, ...runToolCall(call) }
      })
      .filter(({ log }) => log.status === 'ok')

    if (handled.length > 0) {
      messages.push({
        role: 'assistant',
        content: null,
        tool_calls: handled.map(({ call, sentArguments }) => ({
          id: call.id,
          type: 'function',
          function: { name: call.name, arguments: sentArguments },
        })),
      })
      for (const { reply } of handled) messages.push(reply)
    }
    messages.push({ role: 'assistant', content: turn.content })
  })
  return messages
}

export async function consult(ai: Ai, question: string, history: ChatTurn[] = []): Promise<ConsultResponse> {
  const messages: Message[] = [
    { role: 'system', content: SYSTEM_PROMPT },
    ...historyMessages(history),
    { role: 'user', content: question },
  ]
  const calls: ToolCallLog[] = []
  /** Последний успешный черновик: на сайт уходит он. */
  let draft: OrderDraft | undefined
  /** Один раз просим модель исправиться, если она описала несуществующий черновик. */
  let corrected = false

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
      // Модель описала черновик, не вызвав prepare_order: показывать такой текст нельзя, карточки и кнопок за ним нет.
      if (claimsDraft(turn.content) && !calls.some((c) => c.name === PREPARE_ORDER)) {
        if (!withTools || corrected) return { answer: DRAFT_FALLBACK, calls }
        corrected = true
        messages.push({ role: 'assistant', content: turn.content }, { role: 'user', content: DRAFT_CORRECTION })
        continue
      }
      return {
        answer: turn.content || 'Не получилось сформулировать ответ. Попробуйте переспросить.',
        calls,
        ...(draft && { draft }),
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
    for (const { log, reply, draft: prepared } of handled) {
      calls.push(log)
      messages.push(reply)
      // Неудачный prepare_order отменяет прежний черновик: иначе карточка разойдётся с ответом модели.
      if (log.name === PREPARE_ORDER) draft = prepared
    }
  }

  // Недостижимо: последний раунд всегда возвращает ответ выше.
  return { answer: 'Не получилось сформулировать ответ. Попробуйте переспросить.', calls, ...(draft && { draft }) }
}
