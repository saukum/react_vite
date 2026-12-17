import { products } from '../src/data/products.ts'
import { CATEGORIES, type Category } from '../src/types.ts'

export interface FindProductsArgs {
  category?: Category
  /** Максимальная цена в тенге, включительно. */
  maxPrice?: number
}

/** То, что видит модель. Цены — в тенге, ничего лишнего (картинки, цвета). */
export interface CatalogItem {
  id: string
  name: string
  description: string
  category: string
  price_kzt: number
  old_price_kzt?: number
  size: string
  rating: number
  badge?: string
}

export const CATEGORY_KEYS = Object.keys(CATEGORIES) as Category[]

export function isCategory(value: unknown): value is Category {
  return typeof value === 'string' && Object.hasOwn(CATEGORIES, value)
}

/** Поиск по каталогу магазина. Оба фильтра необязательны. */
export function findProducts({ category, maxPrice }: FindProductsArgs): CatalogItem[] {
  return products
    .filter((p) => (category === undefined || p.category === category) && (maxPrice === undefined || p.price <= maxPrice))
    .toSorted((a, b) => a.price - b.price)
    .map((p) => ({
      id: p.id,
      name: p.name,
      description: p.description,
      category: CATEGORIES[p.category],
      price_kzt: p.price,
      ...(p.oldPrice !== undefined && { old_price_kzt: p.oldPrice }),
      size: p.size,
      rating: p.rating,
      ...(p.badge !== undefined && { badge: p.badge }),
    }))
}
