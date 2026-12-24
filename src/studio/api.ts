import type {
  CheckRequest,
  CheckResponse,
  GenerateRequest,
  PhotoVersion,
  RefineRequest,
  RefineResponse,
  SetLiveRequest,
  SetLiveResponse,
  StudioError,
  TranslateResponse,
  VersionsResponse,
} from '../studio-types.ts'

const KEY_STORAGE = 'snezhinka-studio-key'

/** Ключ живёт в sessionStorage: пропадает при закрытии вкладки и не попадает в общий localStorage. */
export function readSavedKey(): string {
  try {
    return sessionStorage.getItem(KEY_STORAGE) ?? ''
  } catch {
    return ''
  }
}

export function saveKey(key: string): void {
  try {
    if (key === '') sessionStorage.removeItem(KEY_STORAGE)
    else sessionStorage.setItem(KEY_STORAGE, key)
  } catch {
    // Хранилище недоступно — ключ действует до обновления страницы.
  }
}

export class StudioApiError extends Error {
  readonly status: number
  constructor(message: string, status: number) {
    super(message)
    this.status = status
  }
}

async function call<T>(apiKey: string, path: string, init: { body?: unknown; signal?: AbortSignal } = {}): Promise<T> {
  let response: Response
  try {
    response = await fetch(path, {
      method: init.body === undefined ? 'GET' : 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        ...(init.body !== undefined && { 'Content-Type': 'application/json' }),
      },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
      signal: init.signal,
    })
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') throw err
    throw new StudioApiError('Нет связи с сервером. Проверьте интернет и попробуйте ещё раз.', 0)
  }

  if (!response.ok) {
    let message = `Ошибка сервера (${response.status}).`
    try {
      const data = (await response.json()) as Partial<StudioError>
      if (typeof data.error === 'string') message = data.error
    } catch {
      // Ответ не JSON — оставляем общее сообщение.
    }
    throw new StudioApiError(message, response.status)
  }
  return (await response.json()) as T
}

export const studioApi = {
  versions: (key: string, productId: string, signal: AbortSignal) =>
    call<VersionsResponse>(key, `/api/studio/versions?product=${encodeURIComponent(productId)}`, { signal }),

  translate: (key: string, prompt: string) => call<TranslateResponse>(key, '/api/studio/translate', { body: { prompt } }),

  generate: (key: string, request: GenerateRequest) => call<PhotoVersion>(key, '/api/studio/generate', { body: request }),

  check: (key: string, request: CheckRequest) => call<CheckResponse>(key, '/api/studio/check', { body: request }),

  refine: (key: string, request: RefineRequest) => call<RefineResponse>(key, '/api/studio/refine', { body: request }),

  setLive: (key: string, request: SetLiveRequest) => call<SetLiveResponse>(key, '/api/studio/live', { body: request }),
}
