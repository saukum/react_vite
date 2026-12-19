import { getProduct } from '../data/products.ts'
import type { CartLine } from '../types.ts'

export const MAX_PER_LINE = 20

export type CartAction =
  | { type: 'add'; productId: string }
  | { type: 'addMany'; items: { productId: string; quantity: number }[] }
  | { type: 'setQuantity'; productId: string; quantity: number }
  | { type: 'remove'; productId: string }
  | { type: 'clear' }

export function cartReducer(state: CartLine[], action: CartAction): CartLine[] {
  switch (action.type) {
    case 'add': {
      const existing = state.find((l) => l.productId === action.productId)
      if (!existing) return [...state, { productId: action.productId, quantity: 1 }]
      return state.map((l) =>
        l.productId === action.productId
          ? { ...l, quantity: Math.min(MAX_PER_LINE, l.quantity + 1) }
          : l,
      )
    }
    case 'addMany': {
      // Позиции из черновика консультанта: прибавляем к тому, что уже в корзине, но не больше MAX_PER_LINE на товар.
      let next = state
      for (const { productId, quantity } of action.items) {
        if (!getProduct(productId) || !Number.isInteger(quantity) || quantity < 1) continue
        const existing = next.find((l) => l.productId === productId)
        const total = Math.min(MAX_PER_LINE, (existing?.quantity ?? 0) + quantity)
        next = existing ? next.map((l) => (l.productId === productId ? { ...l, quantity: total } : l)) : [...next, { productId, quantity: total }]
      }
      return next
    }
    case 'setQuantity': {
      if (action.quantity <= 0) return state.filter((l) => l.productId !== action.productId)
      const quantity = Math.min(MAX_PER_LINE, Math.floor(action.quantity))
      return state.map((l) => (l.productId === action.productId ? { ...l, quantity } : l))
    }
    case 'remove':
      return state.filter((l) => l.productId !== action.productId)
    case 'clear':
      return []
  }
}

const STORAGE_KEY = 'snezhinka-cart-v1'

/** Читает корзину из localStorage и отбрасывает всё, что не похоже на корректные данные. */
export function loadCart(): CartLine[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return []
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    const lines: CartLine[] = []
    for (const item of parsed) {
      if (typeof item !== 'object' || item === null) continue
      const { productId, quantity } = item as Record<string, unknown>
      if (typeof productId !== 'string' || typeof quantity !== 'number') continue
      if (!getProduct(productId) || !Number.isInteger(quantity) || quantity < 1) continue
      lines.push({ productId, quantity: Math.min(MAX_PER_LINE, quantity) })
    }
    return lines
  } catch {
    return []
  }
}

export function saveCart(lines: CartLine[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(lines))
  } catch {
    // Хранилище недоступно (приватный режим, переполнение) — корзина живёт только в памяти.
  }
}
