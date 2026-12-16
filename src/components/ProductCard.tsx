import { useCart } from '../cart/useCart.ts'
import { formatPrice, plural } from '../format.ts'
import { CATEGORIES, type Badge, type Product } from '../types.ts'
import { PlusIcon, StarIcon } from './Icons.tsx'
import { ToyArt } from './ToyArt.tsx'

const BADGE_CLASS: Record<Badge, string> = {
  Хит: 'badge-hit',
  Новинка: 'badge-new',
  Скидка: 'badge-sale',
}

export function ProductCard({ product, onAdded }: { product: Product; onAdded: (name: string) => void }) {
  const { add, quantityOf } = useCart()
  const inCart = quantityOf(product.id)

  return (
    <article className="card">
      <div className="card-media">
        <ToyArt product={product} />
        {product.badge && <span className={`badge ${BADGE_CLASS[product.badge]}`}>{product.badge}</span>}
      </div>
      <div className="card-body">
        <p className="card-cat">
          {CATEGORIES[product.category]} · {product.size}
        </p>
        <h3 className="card-title">{product.name}</h3>
        <p className="card-desc">{product.description}</p>
        <p
          className="card-rating"
          aria-label={`Рейтинг ${product.rating} из 5, ${product.reviews} ${plural(product.reviews, ['отзыв', 'отзыва', 'отзывов'])}`}
        >
          <StarIcon />
          <span aria-hidden="true">{product.rating.toFixed(1)}</span>
          <span className="muted" aria-hidden="true">
            ({product.reviews})
          </span>
        </p>
        <div className="card-buy">
          <p className="price">
            <span>{formatPrice(product.price)}</span>
            {product.oldPrice && <s className="old-price">{formatPrice(product.oldPrice)}</s>}
          </p>
          <button
            type="button"
            className={inCart > 0 ? 'btn btn-soft' : 'btn btn-primary'}
            onClick={() => {
              add(product.id)
              onAdded(product.name)
            }}
          >
            <PlusIcon />
            {inCart > 0 ? `В корзине: ${inCart}` : 'В корзину'}
          </button>
        </div>
      </div>
    </article>
  )
}
