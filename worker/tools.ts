import type { ToolCallStatus } from '../src/consult-types.ts'
import { CATEGORIES } from '../src/types.ts'
import { CATEGORY_KEYS, isCategory, type FindProductsArgs } from './catalog.ts'

export const FIND_PRODUCTS = 'find_products'

/** Описание функции — дословно из задания. */
export const FIND_PRODUCTS_DESCRIPTION =
  'Ищет товары в каталоге магазина. Вызывай всегда, когда покупатель спрашивает о товарах, ценах, наличии или подарке. Не вызывай для приветствий. Оба фильтра необязательны: без них вернёт весь каталог'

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
]

export type ParsedArguments =
  | { status: 'ok'; args: Record<string, unknown>; search: FindProductsArgs }
  | { status: Exclude<ToolCallStatus, 'ok' | 'unknown_function'>; args: Record<string, unknown>; raw?: string; error: string }

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/**
 * Читает и проверяет аргументы, которые прислала модель.
 * Строка, которая не разбирается как JSON, заменяется на {} — обратно модели её не отправляем.
 */
export function parseFindProductsArguments(raw: unknown): ParsedArguments {
  let value: unknown = raw

  if (typeof raw === 'string') {
    try {
      value = JSON.parse(raw)
    } catch {
      return {
        status: 'bad_json',
        args: {},
        raw,
        error: 'Аргументы вызова не прочитались как JSON и заменены на {}.',
      }
    }
  } else if (raw === undefined || raw === null) {
    value = {}
  }

  if (!isPlainObject(value)) {
    return { status: 'bad_args', args: {}, error: 'Аргументы должны быть JSON-объектом, например {"max_price": 5000}.' }
  }

  const search: FindProductsArgs = {}
  const { category, max_price: maxPrice } = value

  if (category !== undefined && category !== null) {
    if (!isCategory(category)) {
      return {
        status: 'bad_args',
        args: value,
        error: `Неизвестная категория. Допустимые значения category: ${CATEGORY_KEYS.join(', ')}. Либо не передавай category.`,
      }
    }
    search.category = category
  }

  if (maxPrice !== undefined && maxPrice !== null) {
    const price = typeof maxPrice === 'string' && /^\d+(\.\d+)?$/.test(maxPrice.trim()) ? Number(maxPrice) : maxPrice
    if (typeof price !== 'number' || !Number.isFinite(price) || price < 0 || price > 1_000_000_000) {
      return {
        status: 'bad_args',
        args: value,
        error: 'max_price должен быть неотрицательным числом в тенге. Либо не передавай max_price.',
      }
    }
    search.maxPrice = price
  }

  return { status: 'ok', args: value, search }
}
