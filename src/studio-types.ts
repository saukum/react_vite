/** Общие типы сайта и Worker для «Фотостудии». */

/** Длина русского промпта. Ограничена, потому что промпты лежат в метаданных R2 (там не больше 2 КБ на объект). */
export const MAX_PROMPT_CHARS = 400
/** Длина английского перевода. */
export const MAX_TRANSLATION_CHARS = 700

/** Одна сгенерированная версия фото товара. */
export interface PhotoVersion {
  id: string
  /** Адрес картинки на сайте. */
  url: string
  /** Промпт, как его написал владелец (по-русски). */
  promptRu: string
  /** Английский перевод, который ушёл в модель. */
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

export interface StudioError {
  error: string
}
