import { useEffect, useMemo, useReducer, type ReactNode } from 'react'
import { DELIVERY_PRICE, FREE_DELIVERY_FROM, getProduct } from '../data/products.ts'
import { cartReducer, loadCart, saveCart } from './cartReducer.ts'
import { CartContext, type CartValue, type DetailedLine } from './useCart.ts'

export function CartProvider({ children }: { children: ReactNode }) {
  const [raw, dispatch] = useReducer(cartReducer, undefined, loadCart)

  useEffect(() => saveCart(raw), [raw])

  const value = useMemo<CartValue>(() => {
    const lines: DetailedLine[] = []
    for (const l of raw) {
      const product = getProduct(l.productId)
      if (product) lines.push({ product, quantity: l.quantity, total: product.price * l.quantity })
    }
    const count = lines.reduce((s, l) => s + l.quantity, 0)
    const subtotal = lines.reduce((s, l) => s + l.total, 0)
    const delivery = count === 0 || subtotal >= FREE_DELIVERY_FROM ? 0 : DELIVERY_PRICE
    return {
      lines,
      count,
      subtotal,
      delivery,
      total: subtotal + delivery,
      toFreeDelivery: count === 0 ? 0 : Math.max(0, FREE_DELIVERY_FROM - subtotal),
      add: (productId) => dispatch({ type: 'add', productId }),
      addMany: (items) => dispatch({ type: 'addMany', items }),
      setQuantity: (productId, quantity) => dispatch({ type: 'setQuantity', productId, quantity }),
      remove: (productId) => dispatch({ type: 'remove', productId }),
      clear: () => dispatch({ type: 'clear' }),
      quantityOf: (productId) => raw.find((l) => l.productId === productId)?.quantity ?? 0,
    }
  }, [raw])

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>
}

