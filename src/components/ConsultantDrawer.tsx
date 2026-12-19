import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { MAX_QUESTION_LENGTH } from '../consult-types.ts'
import type { ConsultChat } from '../consult/useConsultChat.ts'
import { CloseIcon } from './Icons.tsx'
import { OrderDraftCard } from './OrderDraftCard.tsx'

interface Props {
  chat: ConsultChat
  /** Положить товары черновика в корзину; вызывающий открывает корзину. */
  onAddToCart: (items: { productId: string; quantity: number }[]) => void
  onClose: () => void
}

const EXAMPLES = ['Что есть из шаров до 3000 ₸?', 'Подскажите подарок на Новый год', 'Какие у вас наборы?']

/** Панель только показывает разговор; он хранится выше (useConsultChat), поэтому при закрытии не теряется. */
export function ConsultantDrawer({ chat, onAddToCart, onClose }: Props) {
  const { messages, loading, error, ask, reset, setDraftStatus } = chat
  const [question, setQuestion] = useState('')
  const panelRef = useRef<HTMLElement>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const threadRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'
    inputRef.current?.focus()
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = ''
    }
  }, [onClose])

  // К новому сообщению (и при открытии панели) прокручиваем ленту вниз.
  useEffect(() => {
    const thread = threadRef.current
    if (thread) thread.scrollTop = thread.scrollHeight
  }, [messages, loading, error])

  // В корзину можно добавить только последний черновик: прежние уже заменены новым.
  const lastDraftId = messages.findLast((m) => m.role === 'assistant' && m.draft)?.id

  const trimmed = question.trim()
  const canSend = trimmed !== '' && !loading

  async function send(text: string) {
    const q = text.trim()
    if (q === '' || loading) return
    setQuestion('')
    const answered = await ask(q)
    // Не вышло — возвращаем текст в поле, если там ничего не набрано заново.
    if (!answered) setQuestion((current) => (current === '' ? q : current))
  }

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    void send(question)
  }

  function onKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
      e.preventDefault()
      void send(question)
    }
  }

  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <aside
        ref={panelRef}
        tabIndex={-1}
        className="drawer"
        role="dialog"
        aria-modal="true"
        aria-labelledby="consult-title"
      >
        <header className="drawer-head">
          <h2 id="consult-title">Консультант</h2>
          {messages.length > 0 && (
            <button type="button" className="btn consult-reset" onClick={reset}>
              Новый разговор
            </button>
          )}
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Закрыть">
            <CloseIcon />
          </button>
        </header>

        <div className="consult-body">
          <div className="consult-thread" ref={threadRef} role="log" aria-live="polite" aria-busy={loading}>
            {messages.length === 0 && !loading && !error && (
              <div className="consult-empty">
                <p className="muted">Спросите про товары, доставку или соберите заказ: консультант положит его в корзину. Он помнит ваш разговор.</p>
                <div className="chips consult-examples" role="group" aria-label="Примеры вопросов">
                  {EXAMPLES.map((text) => (
                    <button key={text} type="button" className="chip" onClick={() => void send(text)}>
                      {text}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {messages.map((m) =>
              m.role === 'user' ? (
                <p key={m.id} className="consult-question">
                  {m.content}
                </p>
              ) : (
                <div key={m.id} className="consult-turn">
                  <section className="consult-answer" aria-label="Ответ консультанта">
                    <p>{m.content}</p>
                  </section>
                  {m.draft && (
                    <OrderDraftCard
                      draft={m.draft}
                      status={m.draftStatus}
                      superseded={m.id !== lastDraftId}
                      onCancel={() => setDraftStatus(m.id, 'cancelled')}
                      onAddToCart={() => {
                        const items = m.draft!.lines.map(({ id, quantity }) => ({ productId: id, quantity }))
                        setDraftStatus(m.id, 'added')
                        onAddToCart(items)
                      }}
                    />
                  )}
                  <section className="consult-log" aria-label="Журнал вызовов функций">
                    <h3>Журнал</h3>
                    {m.calls.length === 0 ? (
                      <p className="log-none">без функции</p>
                    ) : (
                      <ol>
                        {m.calls.map((call, i) => (
                          <li key={i} className={call.status === 'ok' ? undefined : 'log-bad'}>
                            <code>
                              {call.name}({Object.keys(call.arguments).length === 0 ? '{}' : JSON.stringify(call.arguments)})
                            </code>
                            {call.rawArguments !== undefined && (
                              <span className="log-raw">
                                получено: <code>{call.rawArguments === '' ? '(пусто)' : call.rawArguments}</code> — не JSON, заменено на {'{}'}
                              </span>
                            )}
                            <span>{call.result}</span>
                          </li>
                        ))}
                      </ol>
                    )}
                  </section>
                </div>
              ),
            )}

            {loading && <p className="muted consult-thinking">Консультант смотрит каталог…</p>}
            {error && <p className="notice notice-error">{error}</p>}
          </div>

          <form className="consult-form" onSubmit={onSubmit}>
            <label htmlFor="consult-question" className="sr-only">
              Ваш вопрос
            </label>
            <textarea
              id="consult-question"
              ref={inputRef}
              rows={2}
              maxLength={MAX_QUESTION_LENGTH}
              placeholder={messages.length === 0 ? 'Например: что подарить ребёнку до 5000 ₸?' : 'Ваш ответ или следующий вопрос'}
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              onKeyDown={onKeyDown}
            />
            <div className="consult-row">
              <span className="muted" aria-live="off">
                {question.length} / {MAX_QUESTION_LENGTH}
              </span>
              <button type="submit" className="btn btn-primary" disabled={!canSend}>
                {loading ? 'Думаю…' : 'Спросить'}
              </button>
            </div>
          </form>
        </div>
      </aside>
    </div>
  )
}
