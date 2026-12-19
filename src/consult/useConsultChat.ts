import { useCallback, useRef, useState } from 'react'
import {
  MAX_HISTORY_MESSAGES,
  type ChatEntry,
  type ChatTurn,
  type ConsultError,
  type DraftStatus,
  type ConsultRequest,
  type ConsultResponse,
} from '../consult-types.ts'

/** Что уходит модели: последние MAX_HISTORY_MESSAGES реплик и вызовы функций консультанта. Черновики остаются на сайте. */
function toHistory(entries: ChatEntry[]): ChatTurn[] {
  return entries.slice(-MAX_HISTORY_MESSAGES).map((m): ChatTurn => {
    if (m.role === 'user') return { role: 'user', content: m.content }
    const calls = m.calls.filter((c) => c.status === 'ok').map(({ name, arguments: args }) => ({ name, arguments: args }))
    return { role: 'assistant', content: m.content, ...(calls.length > 0 && { calls }) }
  })
}

/**
 * Разговор с консультантом. Живёт выше панели, поэтому закрытие панели его не стирает;
 * запрос, отправленный перед закрытием, дойдёт и добавит ответ. Обновление страницы разговор сбрасывает.
 */
export function useConsultChat() {
  const [messages, setMessages] = useState<ChatEntry[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  // Актуальный список для ask(): замыкание успело бы устареть между отправкой и ответом.
  const messagesRef = useRef<ChatEntry[]>([])
  const abortRef = useRef<AbortController | null>(null)
  const nextId = useRef(1)

  const commit = useCallback((next: ChatEntry[]) => {
    messagesRef.current = next
    setMessages(next)
  }, [])

  /** true — ответ получен; false — вопрос не ушёл или не получил ответа (текст стоит вернуть в поле ввода). */
  const ask = useCallback(
    async (text: string): Promise<boolean> => {
      const question = text.trim()
      if (question === '' || abortRef.current !== null) return false

      const history = toHistory(messagesRef.current)
      const asked: ChatEntry = { id: nextId.current++, role: 'user', content: question }
      commit([...messagesRef.current, asked])

      const controller = new AbortController()
      abortRef.current = controller
      setLoading(true)
      setError('')

      /** Вопрос без ответа в разговоре не оставляем: иначе модель увидит два вопроса подряд. */
      const dropAsked = () => commit(messagesRef.current.filter((m) => m.id !== asked.id))

      try {
        const body: ConsultRequest = { question, history }
        const response = await fetch('/api/consult', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
          signal: controller.signal,
        })
        const data: unknown = await response.json().catch(() => null)
        if (!response.ok) {
          setError((data as ConsultError | null)?.error ?? 'Не удалось получить ответ. Попробуйте позже.')
          dropAsked()
          return false
        }
        const { answer, calls, draft } = data as ConsultResponse
        commit([...messagesRef.current, { id: nextId.current++, role: 'assistant', content: answer, calls, ...(draft && { draft }) }])
        return true
      } catch (err) {
        // Отмена — это «Новый разговор»: список уже очищен.
        if (controller.signal.aborted) return false
        console.error(err)
        setError('Нет связи с консультантом. Проверьте интернет и попробуйте ещё раз.')
        dropAsked()
        return false
      } finally {
        if (abortRef.current === controller) {
          abortRef.current = null
          setLoading(false)
        }
      }
    },
    [commit],
  )

  /** Запоминает, что покупатель сделал с черновиком этого ответа. */
  const setDraftStatus = useCallback(
    (id: number, status: DraftStatus) => {
      commit(messagesRef.current.map((m) => (m.id === id && m.role === 'assistant' ? { ...m, draftStatus: status } : m)))
    },
    [commit],
  )

  /** Начать разговор заново: забыть всё, что было, и отменить ответ, который ещё ждём. */
  const reset = useCallback(() => {
    abortRef.current?.abort()
    abortRef.current = null
    commit([])
    setLoading(false)
    setError('')
  }, [commit])

  return { messages, loading, error, ask, reset, setDraftStatus }
}

export type ConsultChat = ReturnType<typeof useConsultChat>
