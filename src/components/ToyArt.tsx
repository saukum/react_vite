import { useId, useState, type CSSProperties } from 'react'
import type { Product } from '../types.ts'

/**
 * Фото товара; если его нет или оно не загрузилось — векторная иллюстрация.
 * Фон плитки строится от одного «оттенка» товара и подмешивается к цвету темы,
 * поэтому одинаково хорош в светлой и тёмной теме.
 */
export function ToyArt({ product }: { product: Product }) {
  const uid = useId()
  const [photoFailed, setPhotoFailed] = useState(false)
  const { art, bg, image } = product

  return (
    <div className="toy-art" style={{ '--tint': bg[1] } as CSSProperties} role="img" aria-label={product.name}>
      {image && !photoFailed ? (
        <img
          className="toy-photo"
          src={image}
          alt=""
          width={800}
          height={800}
          loading="lazy"
          decoding="async"
          onError={() => setPhotoFailed(true)}
        />
      ) : art.kind === 'emoji' ? (
        <span className="toy-emoji" aria-hidden="true">
          {art.emoji}
        </span>
      ) : (
        <svg viewBox="0 0 120 140" className="toy-ball" aria-hidden="true">
          <defs>
            <radialGradient id={`${uid}-g`} cx="35%" cy="30%" r="75%">
              <stop offset="0%" stopColor={art.accent} />
              <stop offset="100%" stopColor={art.color} />
            </radialGradient>
            <clipPath id={`${uid}-c`}>
              <circle cx="60" cy="82" r="46" />
            </clipPath>
          </defs>
          <path d="M60 4 v14" stroke="#8a6d2f" strokeWidth="2" fill="none" />
          <rect x="49" y="16" width="22" height="14" rx="3" fill="#d9b26f" />
          <rect x="52" y="12" width="16" height="6" rx="2" fill="#b8924a" />
          <circle cx="60" cy="82" r="46" fill={`url(#${uid}-g)`} />
          {art.stripes && (
            <g clipPath={`url(#${uid}-c)`} stroke="#fff" strokeOpacity=".45" strokeWidth="5">
              <path d="M10 70 Q60 95 110 70" fill="none" />
              <path d="M10 88 Q60 113 110 88" fill="none" />
              <path d="M10 106 Q60 131 110 106" fill="none" />
            </g>
          )}
          <ellipse cx="42" cy="62" rx="9" ry="15" fill="#fff" opacity=".4" transform="rotate(30 42 62)" />
        </svg>
      )}
    </div>
  )
}
