import { createContext, useContext } from 'react'
import type { Product } from '../types.ts'

export interface DetailedLine {
  product: Product
  quantity: number
  total: number
}

export interface CartValue {
  lines: DetailedLine[]
  count: number
  subtotal: number
  delivery: number
  total: number
  /** Сколько не хватает до бесплатной доставки (0, если уже хватает или корзина пуста). */
  toFreeDelivery: number
  add: (productId: string) => void
  /** Добавляет сразу несколько товаров (черновик консультанта); количество прибавляется к уже лежащему в корзине. */
  addMany: (items: { productId: string; quantity: number }[]) => void
  setQuantity: (productId: string, quantity: number) => void
  remove: (productId: string) => void
  clear: () => void
  quantityOf: (productId: string) => number
}

export const CartContext = createContext<CartValue | null>(null)

export function useCart(): CartValue {
  const ctx = useContext(CartContext)
  if (!ctx) throw new Error('useCart нужно вызывать внутри <CartProvider>')
  return ctx
}
