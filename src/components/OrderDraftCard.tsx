import type { DraftStatus, OrderDraft } from '../consult-types.ts'
import { formatPrice } from '../format.ts'

interface Props {
  draft: OrderDraft
  /** Что уже сделано с черновиком; без статуса — ждёт решения. */
  status?: DraftStatus
  /** В разговоре появился более новый черновик: этот добавить в корзину уже нельзя. */
  superseded?: boolean
  onAddToCart: () => void
  onCancel: () => void
}

/**
 * Карточка черновика. Заказ здесь не оформляется: «В корзину» кладёт товары в корзину магазина,
 * а контакты и подтверждение покупатель вводит в её обычной форме оформления.
 */
export function OrderDraftCard({ draft, status, superseded = false, onAddToCart, onCancel }: Props) {
  if (status === 'cancelled') {
    return (
      <section className="order-card" aria-label="Черновик заказа">
        <p className="order-state muted">Черновик отменён. В корзину ничего не добавлено.</p>
      </section>
    )
  }

  const added = status === 'added'

  return (
    <section className={added ? 'order-card order-done' : 'order-card'} aria-label={added ? 'Товары в корзине' : 'Черновик заказа'}>
      <header className="order-head">
        {added ? <h3>Добавлено в корзину</h3> : <h3>Черновик заказа</h3>}
        <p className="muted">{added ? 'Заказ оформляется в корзине' : 'Ещё не в корзине'}</p>
      </header>

      <ul className="order-lines">
        {draft.lines.map((line) => (
          <li key={line.id}>
            <span className="order-name">{line.name}</span>
            <span className="order-qty">
              {line.quantity} × {formatPrice(line.price_kzt)}
            </span>
            <span className="order-sum">{formatPrice(line.total_kzt)}</span>
          </li>
        ))}
      </ul>

      <p className="order-total">
        <span>Сумма</span>
        <strong>{formatPrice(draft.total_kzt)}</strong>
      </p>

      {!added && superseded && <p className="order-state muted">Заменён новым черновиком ниже. Этот в корзину не добавлен.</p>}

      {!added && !superseded && (
        <div className="order-actions">
          <button type="button" className="btn" onClick={onCancel}>
            Отменить
          </button>
          <button type="button" className="btn btn-primary" onClick={onAddToCart}>
            В корзину
          </button>
        </div>
      )}
    </section>
  )
}
