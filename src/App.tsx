import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { CartProvider } from './cart/CartProvider.tsx'
import { useCart } from './cart/useCart.ts'
import { CartDrawer } from './components/CartDrawer.tsx'
import { ConsultantDrawer } from './components/ConsultantDrawer.tsx'
import { useConsultChat } from './consult/useConsultChat.ts'
import { CartIcon, ChatIcon, GiftIcon, LogoMark, ReturnIcon, SearchIcon, TruckIcon } from './components/Icons.tsx'
import { ProductCard } from './components/ProductCard.tsx'
import { ThemeToggle } from './components/ThemeToggle.tsx'
import { FREE_DELIVERY_FROM, products } from './data/products.ts'
import { formatPrice, plural } from './format.ts'
import { useTheme } from './theme/useTheme.ts'
import type { LivePhotosResponse } from './studio-types.ts'
import { CATEGORIES, type Category } from './types.ts'
import './App.css'

type SortKey = 'popular' | 'priceAsc' | 'priceDesc' | 'rating'

const SORTS: Record<SortKey, string> = {
  popular: 'По популярности',
  priceAsc: 'Сначала дешевле',
  priceDesc: 'Сначала дороже',
  rating: 'По рейтингу',
}

/** Фото, которые владелец заменил в «Фотостудии»: id товара → адрес. Не загрузились — остаются исходные. */
function useLivePhotos(): Record<string, string> {
  const [photos, setPhotos] = useState<Record<string, string>>({})
  useEffect(() => {
    const controller = new AbortController()
    fetch('/api/photos', { signal: controller.signal })
      .then((r) => (r.ok ? (r.json() as Promise<LivePhotosResponse>) : null))
      .then((data) => {
        if (!data || typeof data.photos !== 'object' || data.photos === null) return
        // Принимаем только наши адреса /api/photo/…: чужой src на витрине не нужен.
        setPhotos(Object.fromEntries(Object.entries(data.photos).filter(([, url]) => typeof url === 'string' && url.startsWith('/api/photo/'))))
      })
      .catch(() => {})
    return () => controller.abort()
  }, [])
  return photos
}

function Shop() {
  const { count, total, addMany } = useCart()
  const { theme, toggle: toggleTheme } = useTheme()
  const [cartOpen, setCartOpen] = useState(false)
  const [consultOpen, setConsultOpen] = useState(false)
  // Разговор живёт здесь, чтобы консультант помнил его после закрытия панели.
  const consultChat = useConsultChat()
  const [category, setCategory] = useState<Category | 'all'>('all')
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState<SortKey>('popular')
  const [announcement, setAnnouncement] = useState('')
  const livePhotos = useLivePhotos()
  const catalogRef = useRef<HTMLElement>(null)

  const openCart = useCallback(() => setCartOpen(true), [])
  const closeCart = useCallback(() => setCartOpen(false), [])
  const openConsult = useCallback(() => setConsultOpen(true), [])
  const closeConsult = useCallback(() => setConsultOpen(false), [])
  /** «В корзину» в чате: кладём товары, прячем консультанта (разговор остаётся) и показываем корзину для оформления. */
  const addFromConsultant = (items: { productId: string; quantity: number }[]) => {
    addMany(items)
    setConsultOpen(false)
    setCartOpen(true)
  }

  // Товары с фото из «Фотостудии» вместо исходных.
  const shopProducts = useMemo(
    () => products.map((p) => (livePhotos[p.id] ? { ...p, image: livePhotos[p.id] } : p)),
    [livePhotos],
  )

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase()
    const list = shopProducts.filter(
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
  }, [shopProducts, category, query, sort])

  const itemsLabel = (n: number) => `${n} ${plural(n, ['товар', 'товара', 'товаров'])}`

  return (
    <>
      <header className="site-header">
        <div className="container header-row">
          <a className="logo" href="#top" aria-label="Снежинка — на главную">
            <LogoMark />
            <span>Снежинка</span>
          </a>
          <nav className="header-nav" aria-label="Основная навигация">
            <a href="#catalog">Каталог</a>
            <a href="#delivery">Доставка</a>
          </nav>
          <div className="header-actions">
            <ThemeToggle theme={theme} onToggle={toggleTheme} />
            <button type="button" className="btn btn-ghost consult-btn" aria-label="Консультант" onClick={openConsult}>
              <ChatIcon />
              <span className="consult-label">Консультант</span>
            </button>
            <button type="button" className="btn btn-ghost cart-btn" onClick={openCart}>
              <CartIcon />
              <span className="cart-label">Корзина</span>
              {count > 0 && (
                <span className="cart-count" aria-label={`${itemsLabel(count)} на ${formatPrice(total)}`}>
                  {count}
                </span>
              )}
            </button>
          </div>
        </div>
      </header>

      <main id="top">
        <section className="container hero-wrap" aria-labelledby="hero-title">
          <div className="hero">
            <div className="hero-copy">
              <p className="eyebrow">Новогодняя коллекция 2027</p>
              <h1 id="hero-title">Игрушки, с которых начинается праздник</h1>
              <p className="lead">
                Стеклянные шары, фигурки и подвески ручной работы. Бесплатная доставка от {formatPrice(FREE_DELIVERY_FROM)}.
              </p>
              <button
                type="button"
                className="btn btn-light btn-lg"
                onClick={() => catalogRef.current?.scrollIntoView({ behavior: 'smooth' })}
              >
                Смотреть каталог
              </button>
            </div>
            <div className="hero-art" aria-hidden="true">
              <span className="tile t1">🎄</span>
              <span className="tile t2">🔔</span>
              <span className="tile t3">🎅</span>
            </div>
          </div>
        </section>

        <section id="catalog" ref={catalogRef} className="container catalog" aria-labelledby="catalog-title">
          <div className="section-head">
            <h2 id="catalog-title">Каталог</h2>
            <p className="muted" aria-live="polite">
              {itemsLabel(visible.length)}
            </p>
          </div>

          <div className="toolbar">
            <div className="search-box">
              <SearchIcon />
              <input
                type="search"
                placeholder="Поиск игрушек"
                aria-label="Поиск игрушек"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </div>
            <select aria-label="Сортировка" value={sort} onChange={(e) => setSort(e.target.value as SortKey)}>
              {(Object.keys(SORTS) as SortKey[]).map((key) => (
                <option key={key} value={key}>
                  {SORTS[key]}
                </option>
              ))}
            </select>
          </div>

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

          {visible.length === 0 ? (
            <div className="empty">
              <p className="big-emoji" aria-hidden="true">
                🔍
              </p>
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
          <div className="perk">
            <span className="perk-icon">
              <TruckIcon />
            </span>
            <div>
              <h3>Доставка</h3>
              <p>
                От {formatPrice(FREE_DELIVERY_FROM)} — бесплатно. Игрушки едут в ударопрочных коробках.
              </p>
            </div>
          </div>
          <div className="perk">
            <span className="perk-icon">
              <GiftIcon />
            </span>
            <div>
              <h3>Подарочная упаковка</h3>
              <p>Напишите пожелание в комментарии к заказу — аккуратно упакуем.</p>
            </div>
          </div>
          <div className="perk">
            <span className="perk-icon">
              <ReturnIcon />
            </span>
            <div>
              <h3>Возврат</h3>
              <p>Если игрушка пришла с дефектом, заменим или вернём деньги.</p>
            </div>
          </div>
        </section>
      </main>

      <footer className="site-footer">
        <div className="container">
          <p>© 2026 Снежинка. Демонстрационный интернет-магазин: заказы не обрабатываются, оплата не принимается.</p>
          <p>
            Иллюстративные фото —{' '}
            <a href="https://unsplash.com" target="_blank" rel="noreferrer">
              Unsplash
            </a>
            ; реальные товары могут отличаться.
          </p>
        </div>
      </footer>

      {count > 0 && !cartOpen && (
        <button type="button" className="cart-bar" onClick={openCart}>
          <span className="cart-bar-left">
            <CartIcon />
            {itemsLabel(count)}
          </span>
          <strong>{formatPrice(total)}</strong>
        </button>
      )}

      <div className="sr-only" role="status" aria-live="polite">
        {announcement}
      </div>

      {cartOpen && <CartDrawer onClose={closeCart} />}
      {consultOpen && <ConsultantDrawer chat={consultChat} onAddToCart={addFromConsultant} onClose={closeConsult} />}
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
