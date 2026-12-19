import type { ToolCallStatus } from '../src/consult-types.ts'
import { CATEGORIES } from '../src/types.ts'
import { CATEGORY_KEYS, isCategory, type FindProductsArgs } from './catalog.ts'

export const FIND_PRODUCTS = 'find_products'
export const CALC_DELIVERY = 'calc_delivery'
export const PREPARE_ORDER = 'prepare_order'

/** Описание функции — дословно из задания. */
export const PREPARE_ORDER_DESCRIPTION = 'Собирать заказ по критериям клиента и собирать заказ'

/** Описание функции — дословно из задания. */
export const FIND_PRODUCTS_DESCRIPTION =
  'Ищет товары в каталоге магазина. Вызывай всегда, когда покупатель спрашивает о товарах, ценах, наличии или подарке. Не вызывай для приветствий. Оба фильтра необязательны: без них вернёт весь каталог'

/** Описание функции — дословно из задания, включая пробел в конце строки про время и цену (поэтому строки склеены явно). */
export const CALC_DELIVERY_DESCRIPTION =
  'Что делает: принимает вопрос про доставку и возвращает цену время.\n' +
  '\n' +
  '1. Когда вызывать: Когда у клиента есть вопросы про время, цену доставки \n' +
  '2. Когда не вызывать: например, на вопросы о товарах и ценах игрушек (для этого есть `find_products`) и на приветствия.'

export const tools = [
  {
    type: 'function' as const,
    function: {
      name: FIND_PRODUCTS,
      description: FIND_PRODUCTS_DESCRIPTION,
      parameters: {
        type: 'object',
        properties: {
          category: {
            type: 'string',
            enum: CATEGORY_KEYS,
            description: `Категория: ${CATEGORY_KEYS.map((k) => `${k} — ${CATEGORIES[k].toLowerCase()}`).join(', ')}`,
          },
          max_price: {
            type: 'number',
            description: 'Максимальная цена товара в тенге (₸), включительно',
          },
        },
        // Оба фильтра необязательны.
      },
    },
  },
  {
    type: 'function' as const,
    function: {
      name: CALC_DELIVERY,
      description: CALC_DELIVERY_DESCRIPTION,
      parameters: {
        type: 'object',
        properties: {
          city: { type: 'string', description: 'Город доставки, например «Алматы»' },
          order_sum: { type: 'number', description: 'Сумма заказа в тенге (₸), если известна' },
        },
        required: ['city'],
      },
    },
  },
  {
    type: 'function' as const,
    function: {
      name: PREPARE_ORDER,
      description: PREPARE_ORDER_DESCRIPTION,
      parameters: {
        type: 'object',
        properties: {
          items: {
            type: 'array',
            description: 'Список товаров заказа. Цены и сумму не передавай: их считает код.',
            items: {
              type: 'object',
              properties: {
                name: { type: 'string', description: 'Точное название товара из каталога, например «Шар «Рубиновый глянец»»' },
                quantity: { type: 'integer', description: 'Количество штук, целое число от 1 до 20' },
              },
              required: ['name', 'quantity'],
            },
          },
        },
        required: ['items'],
      },
    },
  },
]

type Failure = {
  status: Exclude<ToolCallStatus, 'ok' | 'unknown_function'>
  /** Аргументы, которые уходят обратно модели: при bad_json — {}. */
  args: Record<string, unknown>
  raw?: string
  error: string
}
export type ParsedArguments<T> = { status: 'ok'; args: Record<string, unknown>; value: T } | Failure

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/**
 * Читает аргументы, которые прислала модель. Строка, которая не разбирается как JSON,
 * заменяется на {} — обратно модели её не отправляем.
 */
function readObject(raw: unknown): { ok: true; obj: Record<string, unknown> } | { ok: false; failure: Failure } {
  let value: unknown = raw

  if (typeof raw === 'string') {
    try {
      value = JSON.parse(raw)
    } catch {
      return {
        ok: false,
        failure: { status: 'bad_json', args: {}, raw, error: 'Аргументы вызова не прочитались как JSON и заменены на {}.' },
      }
    }
  } else if (raw === undefined || raw === null) {
    value = {}
  }

  if (!isPlainObject(value)) {
    return {
      ok: false,
      failure: { status: 'bad_args', args: {}, error: 'Аргументы должны быть JSON-объектом, например {"max_price": 5000}.' },
    }
  }
  return { ok: true, obj: value }
}

/** Необязательное неотрицательное число (допускаем числовую строку). undefined — не передано. */
function readOptionalAmount(value: unknown): number | undefined | null {
  if (value === undefined || value === null) return undefined
  const n = typeof value === 'string' && /^\d+(\.\d+)?$/.test(value.trim()) ? Number(value) : value
  return typeof n === 'number' && Number.isFinite(n) && n >= 0 && n <= 1_000_000_000 ? n : null
}

export function parseFindProductsArguments(raw: unknown): ParsedArguments<FindProductsArgs> {
  const read = readObject(raw)
  if (!read.ok) return read.failure
  const { obj } = read

  const search: FindProductsArgs = {}
  const { category, max_price: maxPrice } = obj

  if (category !== undefined && category !== null) {
    if (!isCategory(category)) {
      return {
        status: 'bad_args',
        args: obj,
        error: `Неизвестная категория. Допустимые значения category: ${CATEGORY_KEYS.join(', ')}. Либо не передавай category.`,
      }
    }
    search.category = category
  }

  const price = readOptionalAmount(maxPrice)
  if (price === null) {
    return { status: 'bad_args', args: obj, error: 'max_price должен быть неотрицательным числом в тенге. Либо не передавай max_price.' }
  }
  if (price !== undefined) search.maxPrice = price

  return { status: 'ok', args: obj, value: search }
}

export interface PrepareOrderArgs {
  items: { name: string; quantity: unknown }[]
}

/** Проверяет только форму списка. Есть ли товар в каталоге и подходит ли количество — решает код заказа. */
export function parsePrepareOrderArguments(raw: unknown): ParsedArguments<PrepareOrderArgs> {
  const read = readObject(raw)
  if (!read.ok) return read.failure
  const { obj } = read

  let list: unknown = obj.items
  // Модели иногда присылают массив строкой.
  if (typeof list === 'string') {
    try {
      list = JSON.parse(list)
    } catch {
      list = undefined
    }
  }
  const shapeError = 'items обязателен: непустой список объектов {"name": "название товара", "quantity": 2}.'
  if (!Array.isArray(list) || list.length === 0) return { status: 'bad_args', args: obj, error: shapeError }

  const items: PrepareOrderArgs['items'] = []
  for (const entry of list) {
    if (!isPlainObject(entry) || typeof entry.name !== 'string' || entry.name.length > 200) {
      return { status: 'bad_args', args: obj, error: shapeError }
    }
    items.push({ name: entry.name, quantity: entry.quantity })
  }
  return { status: 'ok', args: obj, value: { items } }
}

export interface CalcDeliveryArgs {
  city: string
  orderSum?: number
}

export function parseCalcDeliveryArguments(raw: unknown): ParsedArguments<CalcDeliveryArgs> {
  const read = readObject(raw)
  if (!read.ok) return read.failure
  const { obj } = read

  const { city, order_sum: orderSum } = obj
  if (typeof city !== 'string' || city.trim() === '' || city.length > 100) {
    return { status: 'bad_args', args: obj, error: 'city обязателен: название города строкой, например "Алматы".' }
  }

  const sum = readOptionalAmount(orderSum)
  if (sum === null) {
    return { status: 'bad_args', args: obj, error: 'order_sum должен быть неотрицательным числом в тенге. Либо не передавай order_sum.' }
  }

  return { status: 'ok', args: obj, value: { city: city.trim(), ...(sum !== undefined && { orderSum: sum }) } }
}
