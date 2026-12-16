import { useEffect, useRef, useState, type FormEvent } from 'react'
import { MAX_PER_LINE } from '../cart/cartReducer.ts'
import { useCart } from '../cart/useCart.ts'
import { FREE_DELIVERY_FROM } from '../data/products.ts'
import { formatPrice, plural } from '../format.ts'
import { CloseIcon, MinusIcon, PlusIcon } from './Icons.tsx'
import { ToyArt } from './ToyArt.tsx'

type Step = 'cart' | 'checkout' | 'done'

interface Props {
  onClose: () => void
}

/** Рендерится только пока корзина открыта, поэтому состояние шага сбрасывается при закрытии. */
export function CartDrawer({ onClose }: Props) {
  const cart = useCart()
  const [step, setStep] = useState<Step>('cart')
  const [orderNumber, setOrderNumber] = useState('')
  const panelRef = useRef<HTMLElement>(null)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'
    panelRef.current?.focus()
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = ''
    }
  }, [onClose])

  const goBackToCart = cart.count === 0 && step === 'checkout'
  const effectiveStep: Step = goBackToCart ? 'cart' : step

  function submitOrder(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    // Демо-магазин: заказ никуда не отправляется, данные формы не сохраняются.
    setOrderNumber(String(Math.floor(100000 + Math.random() * 900000)))
    cart.clear()
    setStep('done')
  }

  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <aside
        ref={panelRef}
        tabIndex={-1}
        className="drawer"
        role="dialog"
        aria-modal="true"
        aria-labelledby="drawer-title"
      >
        <header className="drawer-head">
          <h2 id="drawer-title">
            {effectiveStep === 'cart' && 'Корзина'}
            {effectiveStep === 'checkout' && 'Оформление заказа'}
            {effectiveStep === 'done' && 'Заказ оформлен'}
          </h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Закрыть">
            <CloseIcon />
          </button>
        </header>

        {effectiveStep === 'cart' && (
          <>
            {cart.count === 0 ? (
              <div className="drawer-empty">
                <p className="big-emoji" aria-hidden="true">🎄</p>
                <p>В корзине пока пусто.</p>
                <button type="button" className="btn btn-primary" onClick={onClose}>
                  К покупкам
                </button>
              </div>
            ) : (
              <>
                <ul className="lines">
                  {cart.lines.map(({ product, quantity, total }) => (
                    <li key={product.id} className="line">
                      <div className="line-art">
                        <ToyArt product={product} />
                      </div>
                      <div className="line-info">
                        <p className="line-name">{product.name}</p>
                        <p className="muted">{formatPrice(product.price)} за шт.</p>
                        <div className="qty">
                          <button
                            type="button"
                            className="icon-btn"
                            aria-label={`Уменьшить количество: ${product.name}`}
                            onClick={() => cart.setQuantity(product.id, quantity - 1)}
                          >
                            <MinusIcon />
                          </button>
                          <span aria-live="polite">{quantity}</span>
                          <button
                            type="button"
                            className="icon-btn"
                            aria-label={`Увеличить количество: ${product.name}`}
                            disabled={quantity >= MAX_PER_LINE}
                            onClick={() => cart.setQuantity(product.id, quantity + 1)}
                          >
                            <PlusIcon />
                          </button>
                        </div>
                      </div>
                      <div className="line-side">
                        <strong>{formatPrice(total)}</strong>
                        <button type="button" className="link-btn" onClick={() => cart.remove(product.id)}>
                          Удалить
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
                <footer className="drawer-foot">
                  <p className="delivery-note">
                    {cart.toFreeDelivery > 0
                      ? `Добавьте товаров на ${formatPrice(cart.toFreeDelivery)} — и доставка будет бесплатной`
                      : `Бесплатная доставка от ${formatPrice(FREE_DELIVERY_FROM)} — у вас она уже включена 🎉`}
                  </p>
                  <dl className="totals">
                    <div>
                      <dt>
                        {cart.count} {plural(cart.count, ['товар', 'товара', 'товаров'])}
                      </dt>
                      <dd>{formatPrice(cart.subtotal)}</dd>
                    </div>
                    <div>
                      <dt>Доставка</dt>
                      <dd>{cart.delivery === 0 ? 'Бесплатно' : formatPrice(cart.delivery)}</dd>
                    </div>
                    <div className="grand">
                      <dt>Итого</dt>
                      <dd>{formatPrice(cart.total)}</dd>
                    </div>
                  </dl>
                  <button type="button" className="btn btn-primary btn-wide" onClick={() => setStep('checkout')}>
                    Оформить заказ
                  </button>
                </footer>
              </>
            )}
          </>
        )}

        {effectiveStep === 'checkout' && (
          <form className="checkout" onSubmit={submitOrder}>
            <p className="notice">
              Это демонстрационный магазин: заказ никуда не отправляется, оплата и реальные данные не нужны.
            </p>
            <label>
              Имя
              <input name="name" required autoComplete="name" placeholder="Анна" />
            </label>
            <label>
              Телефон
              <input name="phone" type="tel" required autoComplete="tel" placeholder="+7 900 000-00-00" />
            </label>
            <label>
              Адрес доставки
              <textarea name="address" required rows={3} autoComplete="street-address" placeholder="Город, улица, дом, квартира" />
            </label>
            <label>
              Комментарий к заказу
              <textarea name="comment" rows={2} placeholder="Например, подарочная упаковка" />
            </label>
            <p className="checkout-total">
              К оплате: <strong>{formatPrice(cart.total)}</strong>
            </p>
            <div className="checkout-actions">
              <button type="button" className="btn" onClick={() => setStep('cart')}>
                Назад
              </button>
              <button type="submit" className="btn btn-primary">
                Подтвердить заказ
              </button>
            </div>
          </form>
        )}

        {effectiveStep === 'done' && (
          <div className="drawer-empty">
            <p className="big-emoji" aria-hidden="true">🎁</p>
            <p>
              Спасибо! Заказ <strong>№{orderNumber}</strong> принят (демо).
            </p>
            <p className="muted">С наступающим Новым годом!</p>
            <button type="button" className="btn btn-primary" onClick={onClose}>
              Продолжить покупки
            </button>
          </div>
        )}
      </aside>
    </div>
  )
}
