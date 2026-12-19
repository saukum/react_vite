/** Типы запроса и ответа консультанта — общие для Worker и для сайта. */

export const MAX_QUESTION_LENGTH = 500

export interface ConsultRequest {
  question: string
}

/** Как закончился вызов функции. */
export type ToolCallStatus =
  /** Аргументы прошли проверку, поиск выполнен. */
  | 'ok'
  /** Аргументы не читаются как JSON: модели ушло {} и сообщение об ошибке. */
  | 'bad_json'
  /** JSON прочитан, но значения не подходят (неизвестная категория или город, цена не число). */
  | 'bad_args'
  /** Модель позвала функцию, которой у нас нет. */
  | 'unknown_function'

export interface ToolCallLog {
  /** Имя функции, которое попросила модель. */
  name: string
  /** Аргументы, как они были отправлены обратно модели. При bad_json — {}. */
  arguments: Record<string, unknown>
  /** Сырая строка аргументов, если она не прочиталась как JSON. */
  rawArguments?: string
  status: ToolCallStatus
  /** Что вернул код, готовой строкой: «код вернул 3 товара», «код вернул: Алматы — 1 000 ₸, 1 день» или ошибка. */
  result: string
  /** Что не так, если status не ok. */
  error?: string
}

/** Одна строка заказа. Название и цены взяты из каталога на сервере, не от модели. */
export interface OrderLine {
  id: string
  name: string
  quantity: number
  price_kzt: number
  total_kzt: number
}

/** Черновик заказа: ещё не оформлен, ждёт нажатия «Подтвердить». */
export interface OrderDraft {
  lines: OrderLine[]
  total_kzt: number
}

export interface ConsultResponse {
  answer: string
  /** Пустой массив — модель не вызывала функцию («без функции»). */
  calls: ToolCallLog[]
  /** Черновик заказа, если модель вызвала prepare_order и проверка прошла. */
  draft?: OrderDraft
}

/** Запрос подтверждения: только id и количество, цен и суммы сайт не присылает. */
export interface ConfirmOrderRequest {
  items: { id: string; quantity: number }[]
}

export interface ConfirmOrderResponse {
  orderNumber: string
  order: OrderDraft
}

export interface ConsultError {
  error: string
}
