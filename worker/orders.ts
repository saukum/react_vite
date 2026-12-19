import type { OrderDraft, OrderLine } from '../src/consult-types.ts'
import { products } from '../src/data/products.ts'
import type { Product } from '../src/types.ts'

export const MIN_QUANTITY = 1
export const MAX_QUANTITY = 20
/** Сколько разных товаров может быть в одном заказе. */
export const MAX_LINES = 20

export type OrderResult = { ok: true; draft: OrderDraft } | { ok: false; error: string }

/** Ключ для сравнения названий: регистр, ё/е, кавычки и лишние пробелы не важны. */
function nameKey(name: string): string {
  return name
    .toLowerCase()
    .replaceAll('ё', 'е')
    .replace(/[«»"“”„'`]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

/** Количество — целое число от 1 до 20. Строка вроде "2" не подходит: это не число. */
function readQuantity(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isInteger(value) && value >= MIN_QUANTITY && value <= MAX_QUANTITY ? value : undefined
}

/** Ищет товар по точному названию (или id), а если точного нет — по единственному совпадению по части названия. */
function findByName(raw: string): { product: Product } | { error: string } {
  const key = nameKey(raw)
  if (key === '') return { error: 'Пустое название товара.' }

  const exact = products.find((p) => nameKey(p.name) === key || p.id === raw.trim())
  if (exact) return { product: exact }

  const partial = key.length >= 4 ? products.filter((p) => nameKey(p.name).includes(key)) : []
  if (partial.length === 1) return { product: partial[0]! }
  if (partial.length > 1) {
    return { error: `Название «${raw.slice(0, 60)}» подходит к нескольким товарам: ${partial.map((p) => p.name).join('; ')}. Уточни название.` }
  }
  return { error: `Товара «${raw.slice(0, 60)}» нет в каталоге. Найди точное название через find_products.` }
}

function makeLine(product: Product, quantity: number): OrderLine {
  return { id: product.id, name: product.name, quantity, price_kzt: product.price, total_kzt: product.price * quantity }
}

function makeDraft(lines: OrderLine[]): OrderDraft {
  return { lines, total_kzt: lines.reduce((sum, line) => sum + line.total_kzt, 0) }
}

/** Склеивает повторы одного товара и проверяет, что в сумме не больше MAX_QUANTITY. */
function merge(entries: { product: Product; quantity: number }[]): OrderResult {
  const byId = new Map<string, { product: Product; quantity: number }>()
  for (const { product, quantity } of entries) {
    const prev = byId.get(product.id)
    byId.set(product.id, { product, quantity: (prev?.quantity ?? 0) + quantity })
  }
  if (byId.size > MAX_LINES) return { ok: false, error: `В заказе не больше ${MAX_LINES} разных товаров.` }
  for (const { product, quantity } of byId.values()) {
    if (quantity > MAX_QUANTITY) {
      return { ok: false, error: `Товара «${product.name}» получилось ${quantity} шт., а можно от ${MIN_QUANTITY} до ${MAX_QUANTITY}.` }
    }
  }
  return { ok: true, draft: makeDraft([...byId.values()].map(({ product, quantity }) => makeLine(product, quantity))) }
}

/** Черновик по списку от модели: название и количество. Цены и сумму считаем сами по каталогу. */
export function buildDraft(items: { name: string; quantity: unknown }[]): OrderResult {
  if (items.length === 0) return { ok: false, error: 'Список товаров пуст.' }
  const entries: { product: Product; quantity: number }[] = []
  for (const item of items) {
    const found = findByName(item.name)
    if ('error' in found) return { ok: false, error: found.error }
    const quantity = readQuantity(item.quantity)
    if (quantity === undefined) {
      return { ok: false, error: `Количество товара «${found.product.name}» должно быть целым числом от ${MIN_QUANTITY} до ${MAX_QUANTITY}.` }
    }
    entries.push({ product: found.product, quantity })
  }
  return merge(entries)
}

/** Подтверждение: сайт прислал только id и количество. Всё проверяем и считаем заново. */
export function rebuildDraft(raw: unknown): OrderResult {
  if (!Array.isArray(raw) || raw.length === 0) return { ok: false, error: 'В заказе нет товаров.' }
  if (raw.length > MAX_LINES) return { ok: false, error: `В заказе не больше ${MAX_LINES} разных товаров.` }
  const entries: { product: Product; quantity: number }[] = []
  for (const item of raw) {
    const { id, quantity: rawQuantity } = (typeof item === 'object' && item !== null ? item : {}) as { id?: unknown; quantity?: unknown }
    const product = typeof id === 'string' ? products.find((p) => p.id === id) : undefined
    if (!product) return { ok: false, error: 'Одного из товаров нет в каталоге. Соберите заказ заново.' }
    const quantity = readQuantity(rawQuantity)
    if (quantity === undefined) return { ok: false, error: `Количество товара «${product.name}» должно быть целым числом от ${MIN_QUANTITY} до ${MAX_QUANTITY}.` }
    entries.push({ product, quantity })
  }
  return merge(entries)
}

/** Номер принятого заказа. Нигде не сохраняется. */
export function newOrderNumber(): string {
  const [n] = crypto.getRandomValues(new Uint32Array(1))
  return `СН-${String(n! % 1_000_000).padStart(6, '0')}`
}
