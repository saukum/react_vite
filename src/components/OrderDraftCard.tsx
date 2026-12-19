import { useState } from 'react'
import type { ConfirmOrderRequest, ConfirmOrderResponse, ConsultError, OrderDraft } from '../consult-types.ts'
import { formatPrice } from '../format.ts'

interface Props {
  draft: OrderDraft
  /** В разговоре появился более новый черновик: этот подтвердить уже нельзя. */
  superseded?: boolean
}

type Stage =
  | { name: 'draft' }
  | { name: 'sending' }
  | { name: 'cancelled' }
  | { name: 'done'; orderNumber: string; order: OrderDraft }

/** Карточка черновика. Заказ создаётся только кнопкой «Подтвердить»: она шлёт отдельный запрос, а не вопрос модели. */
export function OrderDraftCard({ draft, superseded = false }: Props) {
  const [stage, setStage] = useState<Stage>({ name: 'draft' })
  const [error, setError] = useState('')

  async function confirm() {
    setStage({ name: 'sending' })
    setError('')
    // Цены и сумму не отправляем: сервер берёт их из каталога.
    const body: ConfirmOrderRequest = { items: draft.lines.map(({ id, quantity }) => ({ id, quantity })) }
    try {
      const response = await fetch('/api/order/confirm', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      const data: unknown = await response.json().catch(() => null)
      if (!response.ok) {
        setError((data as ConsultError | null)?.error ?? 'Не удалось оформить заказ. Попробуйте ещё раз.')
        setStage({ name: 'draft' })
        return
      }
      const { orderNumber, order } = data as ConfirmOrderResponse
      setStage({ name: 'done', orderNumber, order })
    } catch (err) {
      console.error(err)
      setError('Нет связи с магазином. Проверьте интернет и попробуйте ещё раз.')
      setStage({ name: 'draft' })
    }
  }

  if (stage.name === 'cancelled') {
    return (
      <section className="order-card" aria-label="Черновик заказа">
        <p className="order-state muted">Черновик отменён. Заказ не оформлен.</p>
      </section>
    )
  }

  const done = stage.name === 'done'
  const shown = done ? stage.order : draft
  const sending = stage.name === 'sending'

  return (
    <section className={done ? 'order-card order-done' : 'order-card'} aria-label={done ? 'Заказ принят' : 'Черновик заказа'}>
      {done ? (
        <header className="order-head">
          <h3>Заказ принят</h3>
          <p className="order-number">№ {stage.orderNumber}</p>
        </header>
      ) : (
        <header className="order-head">
          <h3>Черновик заказа</h3>
          <p className="muted">Ещё не оформлен</p>
        </header>
      )}

      <ul className="order-lines">
        {shown.lines.map((line) => (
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
        <strong>{formatPrice(shown.total_kzt)}</strong>
      </p>

      {error && <p className="notice notice-error">{error}</p>}

      {!done && superseded && <p className="order-state muted">Заменён новым черновиком ниже. Этот не оформлен.</p>}

      {!done && !superseded && (
        <div className="order-actions">
          <button type="button" className="btn" onClick={() => setStage({ name: 'cancelled' })} disabled={sending}>
            Отменить
          </button>
          <button type="button" className="btn btn-primary" onClick={() => void confirm()} disabled={sending}>
            {sending ? 'Оформляю…' : 'Подтвердить'}
          </button>
        </div>
      )}
    </section>
  )
}
