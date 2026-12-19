import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import {
  MAX_QUESTION_LENGTH,
  type ConsultError,
  type ConsultResponse,
} from '../consult-types.ts'
import { CloseIcon } from './Icons.tsx'
import { OrderDraftCard } from './OrderDraftCard.tsx'

interface Props {
  onClose: () => void
}

const EXAMPLES = ['Что есть из шаров до 3000 ₸?', 'Подскажите подарок на Новый год', 'Какие у вас наборы?']

/** Рендерится только пока панель открыта, поэтому вопрос и ответ сбрасываются при закрытии. */
export function ConsultantDrawer({ onClose }: Props) {
  const [question, setQuestion] = useState('')
  const [loading, setLoading] = useState(false)
  const [result, setResult] = useState<ConsultResponse | null>(null)
  const [error, setError] = useState('')
  const [runId, setRunId] = useState(0)
  const panelRef = useRef<HTMLElement>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const abortRef = useRef<AbortController | null>(null)

  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'
    inputRef.current?.focus()
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = ''
      abortRef.current?.abort()
    }
  }, [onClose])

  const trimmed = question.trim()
  const canSend = trimmed !== '' && !loading

  async function ask(text: string) {
    const q = text.trim()
    if (q === '' || loading) return
    abortRef.current?.abort()
    const controller = new AbortController()
    abortRef.current = controller

    setLoading(true)
    setError('')
    setResult(null)
    try {
      const response = await fetch('/api/consult', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: q }),
        signal: controller.signal,
      })
      const data: unknown = await response.json().catch(() => null)
      if (!response.ok) {
        setError((data as ConsultError | null)?.error ?? 'Не удалось получить ответ. Попробуйте позже.')
      } else {
        setResult(data as ConsultResponse)
        setRunId((id) => id + 1)
      }
    } catch (err) {
      if (controller.signal.aborted) return
      console.error(err)
      setError('Нет связи с консультантом. Проверьте интернет и попробуйте ещё раз.')
    } finally {
      if (abortRef.current === controller) setLoading(false)
    }
  }

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    void ask(question)
  }

  function onKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
      e.preventDefault()
      void ask(question)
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
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Закрыть">
            <CloseIcon />
          </button>
        </header>

        <div className="consult-body">
          <form className="consult-form" onSubmit={onSubmit}>
            <label htmlFor="consult-question">Ваш вопрос</label>
            <textarea
              id="consult-question"
              ref={inputRef}
              rows={3}
              maxLength={MAX_QUESTION_LENGTH}
              placeholder="Например: что подарить ребёнку до 5000 ₸?"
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

          {result === null && !loading && !error && (
            <div className="chips consult-examples" role="group" aria-label="Примеры вопросов">
              {EXAMPLES.map((text) => (
                <button
                  key={text}
                  type="button"
                  className="chip"
                  onClick={() => {
                    setQuestion(text)
                    void ask(text)
                  }}
                >
                  {text}
                </button>
              ))}
            </div>
          )}

          <div className="consult-result" role="status" aria-live="polite" aria-busy={loading}>
            {loading && <p className="muted consult-thinking">Консультант смотрит каталог…</p>}
            {error && <p className="notice notice-error">{error}</p>}
            {result && (
              <>
                <section className="consult-answer" aria-label="Ответ консультанта">
                  <p>{result.answer}</p>
                </section>
                {/* key: на новый ответ карточка создаётся заново, прежнее подтверждение к нему не переходит. */}
                {result.draft && <OrderDraftCard key={runId} draft={result.draft} />}
                <section className="consult-log" aria-label="Журнал вызовов функций">
                  <h3>Журнал</h3>
                  {result.calls.length === 0 ? (
                    <p className="log-none">без функции</p>
                  ) : (
                    <ol>
                      {result.calls.map((call, i) => (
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
              </>
            )}
          </div>
        </div>
      </aside>
    </div>
  )
}
