import { useCallback, useMemo, useRef, useState } from 'react'
import { CartProvider } from './cart/CartProvider.tsx'
import { useCart } from './cart/useCart.ts'
import { CartDrawer } from './components/CartDrawer.tsx'
import { ProductCard } from './components/ProductCard.tsx'
import { products, FREE_DELIVERY_FROM } from './data/products.ts'
import { formatPrice, plural } from './format.ts'
import { CATEGORIES, type Category } from './types.ts'
import './App.css'

type SortKey = 'popular' | 'priceAsc' | 'priceDesc' | 'rating'

const SORTS: Record<SortKey, string> = {
  popular: 'По популярности',
  priceAsc: 'Сначала дешевле',
  priceDesc: 'Сначала дороже',
  rating: 'По рейтингу',
}

function Shop() {
  const { count, total } = useCart()
  const [cartOpen, setCartOpen] = useState(false)
  const [category, setCategory] = useState<Category | 'all'>('all')
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState<SortKey>('popular')
  const [announcement, setAnnouncement] = useState('')
  const catalogRef = useRef<HTMLElement>(null)

  const closeCart = useCallback(() => setCartOpen(false), [])

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase()
    const list = products.filter(
      (p) =>
        (category === 'all' || p.category === category) &&
        (q === '' || p.name.toLowerCase().includes(q) || p.description.toLowerCase().includes(q)),
    )
    switch (sort) {
      case 'priceAsc':
        return list.toSorted((a, b) => a.price - b.price)
      case 'priceDesc':
        return list.toSorted((a, b) => b.price - a.price)
      case 'rating':
        return list.toSorted((a, b) => b.rating - a.rating || b.reviews - a.reviews)
      case 'popular':
        return list.toSorted((a, b) => b.reviews - a.reviews)
    }
  }, [category, query, sort])

  return (
    <>
      <div className="snow" aria-hidden="true">
        {Array.from({ length: 24 }, (_, i) => (
          <i key={i} style={{ '--i': i } as React.CSSProperties} />
        ))}
      </div>

      <header className="site-header">
        <div className="container header-row">
          <a className="logo" href="#top" aria-label="Снежинка — на главную">
            <span aria-hidden="true">❄️</span> Снежинка
          </a>
          <nav className="header-nav" aria-label="Основная навигация">
            <a href="#catalog">Каталог</a>
            <a href="#delivery">Доставка</a>
          </nav>
          <button type="button" className="btn cart-btn" onClick={() => setCartOpen(true)}>
            <span aria-hidden="true">🛒</span> Корзина
            {count > 0 && (
              <span className="cart-count" aria-label={`${count} ${plural(count, ['товар', 'товара', 'товаров'])} на ${formatPrice(total)}`}>
                {count}
              </span>
            )}
          </button>
        </div>
      </header>

      <main id="top">
        <section className="hero">
          <div className="container hero-inner">
            <div>
              <p className="eyebrow">Новогодняя коллекция</p>
              <h1>Игрушки, с которых начинается праздник</h1>
              <p className="lead">
                Стеклянные шары, фигурки и подвески ручной работы. Соберите ёлку мечты — доставим бесплатно при заказе от{' '}
                {formatPrice(FREE_DELIVERY_FROM)}.
              </p>
              <button
                type="button"
                className="btn btn-primary btn-lg"
                onClick={() => catalogRef.current?.scrollIntoView({ behavior: 'smooth' })}
              >
                Смотреть каталог
              </button>
            </div>
            <div className="hero-art" aria-hidden="true">
              <span className="hero-tree">🎄</span>
              <span className="hero-orn o1">🔴</span>
              <span className="hero-orn o2">🔔</span>
              <span className="hero-orn o3">⭐</span>
            </div>
          </div>
        </section>

        <section id="catalog" ref={catalogRef} className="container catalog" aria-labelledby="catalog-title">
          <h2 id="catalog-title">Каталог</h2>

          <div className="toolbar">
            <div className="chips" role="group" aria-label="Категории">
              <button type="button" className="chip" aria-pressed={category === 'all'} onClick={() => setCategory('all')}>
                Все
              </button>
              {(Object.keys(CATEGORIES) as Category[]).map((key) => (
                <button
                  key={key}
                  type="button"
                  className="chip"
                  aria-pressed={category === key}
                  onClick={() => setCategory(key)}
                >
                  {CATEGORIES[key]}
                </button>
              ))}
            </div>
            <div className="toolbar-right">
              <input
                type="search"
                className="search"
                placeholder="Поиск игрушек"
                aria-label="Поиск игрушек"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
              <select aria-label="Сортировка" value={sort} onChange={(e) => setSort(e.target.value as SortKey)}>
                {(Object.keys(SORTS) as SortKey[]).map((key) => (
                  <option key={key} value={key}>
                    {SORTS[key]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <p className="muted result-count">
            Найдено: {visible.length} {plural(visible.length, ['товар', 'товара', 'товаров'])}
          </p>

          {visible.length === 0 ? (
            <div className="empty">
              <p className="big-emoji" aria-hidden="true">🔍</p>
              <p>Ничего не нашлось. Попробуйте изменить запрос или категорию.</p>
              <button
                type="button"
                className="btn"
                onClick={() => {
                  setQuery('')
                  setCategory('all')
                }}
              >
                Сбросить фильтры
              </button>
            </div>
          ) : (
            <div className="grid">
              {visible.map((p) => (
                <ProductCard key={p.id} product={p} onAdded={(name) => setAnnouncement(`«${name}» добавлен в корзину`)} />
              ))}
            </div>
          )}
        </section>

        <section id="delivery" className="container perks" aria-label="Условия магазина">
          <div>
            <h3>🚚 Доставка</h3>
            <p>
              От {formatPrice(FREE_DELIVERY_FROM)} — бесплатно, иначе фиксированная стоимость. Игрушки упаковываем в
              ударопрочные коробки.
            </p>
          </div>
          <div>
            <h3>🎁 Подарочная упаковка</h3>
            <p>Укажите пожелание в комментарии к заказу — аккуратно упакуем.</p>
          </div>
          <div>
            <h3>↩️ Возврат</h3>
            <p>Если игрушка пришла с дефектом, заменим или вернём деньги.</p>
          </div>
        </section>
      </main>

      <footer className="site-footer">
        <div className="container">
          <p>© 2026 Снежинка. Демонстрационный интернет-магазин: заказы не обрабатываются, оплата не принимается.</p>
        </div>
      </footer>

      <div className="sr-only" role="status" aria-live="polite">
        {announcement}
      </div>

      {cartOpen && <CartDrawer onClose={closeCart} />}
    </>
  )
}

export default function App() {
  return (
    <CartProvider>
      <Shop />
    </CartProvider>
  )
}
