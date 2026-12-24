/** Общие типы сайта и Worker для «Фотостудии». */

/** Длина русского промпта. */
export const MAX_PROMPT_CHARS = 400
/** Длина английского перевода. */
export const MAX_TRANSLATION_CHARS = 700

/**
 * Добавка к английскому промпту, когда включено «Усилить контраст товара».
 * Нужна, потому что модель сама не следит за контрастом: светлый товар на светлом фоне, в бороде или меху теряется.
 */
export const CONTRAST_HINT =
  'Make the product the clear focal point: sharp focus, bright light on it, strong color and tonal contrast with the background so that it never blends into the background, hands, beard, fur or any other light object; keep the whole product visible.'

/** «Создать с проверкой»: сколько раз самое большее рисуем. */
export const MAX_ATTEMPTS = 3
/** Длина одной строки, дописанной после неудачной проверки. */
export const MAX_FIX_LINE_CHARS = 250

/** Итоговый промпт: перевод, возможно CONTRAST_HINT через пробел и дописанные строки, каждая с новой строки. */
export const MAX_FINAL_PROMPT_CHARS =
  MAX_TRANSLATION_CHARS + CONTRAST_HINT.length + 1 + (MAX_ATTEMPTS - 1) * (MAX_FIX_LINE_CHARS + 1)

/** Одна сгенерированная версия фото товара. */
export interface PhotoVersion {
  id: string
  /** Адрес картинки на сайте. */
  url: string
  /** Промпт, как его написал владелец (по-русски). */
  promptRu: string
  /** Английский промпт, который ушёл в модель: перевод и, если было включено усиление контраста, добавка к нему. */
  promptEn: string
  /** ISO-время создания. */
  createdAt: string
}

export interface TranslateRequest {
  prompt: string
}

export interface TranslateResponse {
  english: string
}

export interface GenerateRequest {
  productId: string
  promptRu: string
  promptEn: string
}

export interface VersionsResponse {
  /** id версии, которая сейчас стоит на сайте; null — на сайте исходное фото. */
  live: string | null
  /** Новые сверху. */
  versions: PhotoVersion[]
}

export interface SetLiveRequest {
  productId: string
  /** null — вернуть исходное фото. */
  versionId: string | null
}

export interface SetLiveResponse {
  live: string | null
}

/** Что показывает витрина: id товара → адрес замены. Товаров без замены в списке нет. */
export interface LivePhotosResponse {
  photos: Record<string, string>
}

export interface CheckRequest {
  productId: string
  versionId: string
}

export interface CheckAnswer {
  question: string
  answer: 'да' | 'нет'
  /** Одна фраза, почему так. */
  reason: string
}

export interface CheckResponse {
  answers: CheckAnswer[]
}

/** Вопрос, на который проверка ответила «нет». */
export type CheckProblem = Pick<CheckAnswer, 'question' | 'reason'>

export interface RefineRequest {
  productId: string
  versionId: string
  problems: CheckProblem[]
}

export interface RefineResponse {
  /** Строка на английском, которую дописывают к промпту. */
  line: string
  /** Она же по-русски, для владельца. */
  lineRu: string
}

export interface StudioError {
  error: string
}
