import { FREE_DELIVERY_FROM } from '../src/data/products.ts'

export interface DeliveryRate {
  /** Как город назван в ответе. */
  city: string
  price: number
  /** Срок словами, например «1 день» или «3–5 дней». */
  time: string
}

const ALMATY: DeliveryRate = { city: 'Алматы', price: 1000, time: '1 день' }
const ASTANA: DeliveryRate = { city: 'Астана', price: 1500, time: '2 дня' }

/** Остальные города Казахстана: единый тариф. */
const OTHER_PRICE = 2500
const OTHER_TIME = '3–5 дней'
const OTHER_CITIES = [
  'Шымкент', 'Караганда', 'Актобе', 'Тараз', 'Павлодар', 'Усть-Каменогорск', 'Семей', 'Атырау',
  'Костанай', 'Кызылорда', 'Уральск', 'Петропавловск', 'Актау', 'Темиртау', 'Туркестан', 'Кокшетау',
  'Талдыкорган', 'Экибастуз', 'Рудный', 'Жезказган', 'Конаев', 'Балхаш', 'Сатпаев', 'Степногорск',
  'Кентау', 'Аксу', 'Жанаозен', 'Лисаковск', 'Риддер', 'Аркалык',
]

/** Ключ для сравнения: регистр, ё/е, пробелы, дефисы, «г.» и «город» не важны. */
function key(name: string): string {
  return name
    .toLowerCase()
    .replaceAll('ё', 'е')
    .replace(/^(город|г\.?)\s+/, '')
    .replace(/[\s-]+/g, '')
}

const RATES = new Map<string, DeliveryRate>()
RATES.set(key('Алматы'), ALMATY)
RATES.set(key('Алма-Ата'), ALMATY)
RATES.set(key('Астана'), ASTANA)
RATES.set(key('Нур-Султан'), ASTANA)
RATES.set(key('Нурсултан'), ASTANA)
for (const city of OTHER_CITIES) RATES.set(key(city), { city, price: OTHER_PRICE, time: OTHER_TIME })
// Старые и казахские названия.
RATES.set(key('Оскемен'), RATES.get(key('Усть-Каменогорск'))!)
RATES.set(key('Орал'), RATES.get(key('Уральск'))!)

export interface DeliveryQuote {
  city: string
  /** Сколько заплатит покупатель; 0 — доставка бесплатна. */
  price_kzt: number
  /** Обычная цена без учёта порога бесплатной доставки. */
  standard_price_kzt: number
  time: string
  free: boolean
  free_from_kzt: number
  /** Подсказка модели, если сумма заказа не названа. */
  note?: string
}

/** Считает доставку. Неизвестный город — undefined. */
export function calcDelivery(city: string, orderSum?: number): DeliveryQuote | undefined {
  const rate = RATES.get(key(city.trim()))
  if (!rate) return undefined
  const free = orderSum !== undefined && orderSum >= FREE_DELIVERY_FROM
  return {
    city: rate.city,
    price_kzt: free ? 0 : rate.price,
    standard_price_kzt: rate.price,
    time: rate.time,
    free,
    free_from_kzt: FREE_DELIVERY_FROM,
    ...(orderSum === undefined && { note: 'Сумма заказа не указана: цена без учёта бесплатной доставки от free_from_kzt.' }),
  }
}
