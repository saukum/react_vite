import { useCart } from '../cart/useCart.ts'
import { formatPrice, plural } from '../format.ts'
import { CATEGORIES, type Product } from '../types.ts'
import { ToyArt } from './ToyArt.tsx'

export function ProductCard({ product, onAdded }: { product: Product; onAdded: (name: string) => void }) {
  const { add, quantityOf } = useCart()
  const inCart = quantityOf(product.id)

  return (
    <article className="card">
      <div className="card-media">
        <ToyArt product={product} />
        {product.badge && (
          <span className={`badge badge-${product.badge === 'Скидка' ? 'sale' : product.badge === 'Новинка' ? 'new' : 'hit'}`}>
            {product.badge}
          </span>
        )}
      </div>
      <div className="card-body">
        <p className="card-cat">
          {CATEGORIES[product.category]} · {product.size}
        </p>
        <h3 className="card-title">{product.name}</h3>
        <p className="card-desc">{product.description}</p>
        <p className="card-rating" aria-label={`Рейтинг ${product.rating} из 5, ${product.reviews} ${plural(product.reviews, ['отзыв', 'отзыва', 'отзывов'])}`}>
          <span aria-hidden="true">★ {product.rating.toFixed(1)}</span>
          <span className="muted" aria-hidden="true"> ({product.reviews})</span>
        </p>
        <div className="card-buy">
          <p className="price">
            <span>{formatPrice(product.price)}</span>
            {product.oldPrice && <s className="old-price">{formatPrice(product.oldPrice)}</s>}
          </p>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              add(product.id)
              onAdded(product.name)
            }}
          >
            {inCart > 0 ? `В корзине: ${inCart}` : 'В корзину'}
          </button>
        </div>
      </div>
    </article>
  )
}
