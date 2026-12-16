export const CATEGORIES = {
  balls: 'Шары',
  figures: 'Фигурки',
  pendants: 'Подвески',
  toppers: 'Верхушки',
  sets: 'Наборы',
} as const

export type Category = keyof typeof CATEGORIES

export type Badge = 'Хит' | 'Новинка' | 'Скидка'

export type ToyArtSpec =
  | { kind: 'ball'; color: string; accent: string; stripes?: boolean }
  | { kind: 'emoji'; emoji: string }

export interface Product {
  id: string
  name: string
  description: string
  /** Цена в тенге. */
  price: number
  /** Цена до скидки, если она есть. */
  oldPrice?: number
  category: Category
  rating: number
  reviews: number
  badge?: Badge
  /** Размер или состав, показывается на карточке. */
  size: string
  /** Цвета градиента фона карточки. */
  bg: [string, string]
  /** Фото товара из public/images. Если не загрузилось — показываем art. */
  image?: string
  art: ToyArtSpec
}

export interface CartLine {
  productId: string
  quantity: number
}
