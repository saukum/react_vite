import { useCallback, useEffect, useState, type FormEvent } from 'react'
import '../App.css'
import './Studio.css'
import { LogoMark } from '../components/Icons.tsx'
import { ThemeToggle } from '../components/ThemeToggle.tsx'
import { products } from '../data/products.ts'
import { useTheme } from '../theme/useTheme.ts'
import { CATEGORIES, type Product } from '../types.ts'
import { CONTRAST_HINT, MAX_PROMPT_CHARS, type CheckAnswer, type PhotoVersion, type VersionsResponse } from '../studio-types.ts'
import { readSavedKey, saveKey, studioApi, StudioApiError } from './api.ts'

type Phase = 'idle' | 'translating' | 'generating'

const dateFormat = new Intl.DateTimeFormat('ru-RU', { dateStyle: 'medium', timeStyle: 'short' })

function errorText(err: unknown): string {
  return err instanceof StudioApiError ? err.message : 'Что-то пошло не так. Попробуйте ещё раз.'
}

/** Имя файла для «Скачать»: товар, время и расширение из адреса картинки. */
function fileName(productId: string, version: PhotoVersion): string {
  const extension = version.url.split('.').pop() ?? 'png'
  const stamp = version.createdAt.slice(0, 16).replace(/[-:T]/g, '')
  return `${productId}-${stamp}.${extension}`
}

function KeyGate({ initialError, onSubmit }: { initialError: string; onSubmit: (key: string) => void }) {
  const [value, setValue] = useState('')
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (value.trim() !== '') onSubmit(value.trim())
  }
  return (
    <form className="studio-gate" onSubmit={submit}>
      <h1>Фотостудия</h1>
      <p className="muted">Страница для владельца магазина. Введите ключ доступа.</p>
      <label htmlFor="studio-key">Ключ доступа</label>
      <input
        id="studio-key"
        type="password"
        autoComplete="off"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        aria-describedby={initialError ? 'studio-key-error' : undefined}
      />
      {initialError && (
        <p id="studio-key-error" className="studio-error" role="alert">
          {initialError}
        </p>
      )}
      <button type="submit" className="btn btn-primary" disabled={value.trim() === ''}>
        Войти
      </button>
    </form>
  )
}

function PhotoCard({
  product,
  title,
  imageUrl,
  isLive,
  version,
  busy,
  onPublish,
  onCheck,
}: {
  product: Product
  title: string
  imageUrl: string
  isLive: boolean
  /** Нет у исходного фото. */
  version?: PhotoVersion
  busy: boolean
  onPublish: () => void
  /** Нет у исходного фото: проверять нечего. */
  onCheck?: () => Promise<CheckAnswer[]>
}) {
  const [checking, setChecking] = useState(false)
  const [answers, setAnswers] = useState<CheckAnswer[] | null>(null)
  const [checkError, setCheckError] = useState('')

  const check = async () => {
    if (!onCheck) return
    setChecking(true)
    setAnswers(null)
    setCheckError('')
    try {
      setAnswers(await onCheck())
    } catch (err) {
      setCheckError(errorText(err))
    } finally {
      setChecking(false)
    }
  }

  return (
    <article className={isLive ? 'photo-card is-live' : 'photo-card'}>
      <a className="photo-frame" href={imageUrl} target="_blank" rel="noreferrer" aria-label={`${title}: открыть в полном размере`}>
        <img src={imageUrl} alt={`${product.name} — ${title.toLowerCase()}`} width={1024} height={1024} loading="lazy" decoding="async" />
        {isLive && <span className="badge badge-new photo-live">На сайте</span>}
      </a>
      <div className="photo-body">
        {checking && (
          <p className="muted" role="status">
            Проверяю фото…
          </p>
        )}
        {checkError && (
          <p className="studio-error" role="alert">
            {checkError}
          </p>
        )}
        {answers && (
          <ul className="photo-check" aria-label={`${title}: результаты проверки`} aria-live="polite">
            {answers.map((a, i) => (
              <li key={i}>
                <span className="photo-check-question">{a.question}</span>{' '}
                <strong className={a.answer === 'да' ? 'is-yes' : 'is-no'}>{a.answer}</strong>
                <span className="muted">{a.reason}</span>
              </li>
            ))}
          </ul>
        )}
        <h3>{title}</h3>
        {version ? (
          <>
            <p className="photo-date muted">{dateFormat.format(new Date(version.createdAt))}</p>
            <dl className="photo-prompts">
              <dt>Промпт</dt>
              <dd lang="ru">{version.promptRu}</dd>
              <dt>Ушло в модель (англ.)</dt>
              <dd lang="en" className="muted">
                {version.promptEn}
              </dd>
            </dl>
          </>
        ) : (
          <p className="muted">Фото из каталога без изменений.</p>
        )}
        <div className="photo-actions">
          {onCheck && (
            <button type="button" className="btn" disabled={checking} onClick={check}>
              {checking ? 'Проверяю…' : 'Проверить'}
            </button>
          )}
          {version && (
            <a className="btn" href={version.url} download={fileName(product.id, version)}>
              Скачать
            </a>
          )}
          <button type="button" className={isLive ? 'btn btn-soft' : 'btn btn-primary'} disabled={isLive || busy} onClick={onPublish}>
            {version ? (isLive ? 'Уже на сайте' : 'Заменить на сайте') : isLive ? 'Уже на сайте' : 'Вернуть исходное'}
          </button>
        </div>
      </div>
    </article>
  )
}

function Workspace({ apiKey, onAuthError }: { apiKey: string; onAuthError: (message: string) => void }) {
  const [productId, setProductId] = useState(products[0]!.id)
  const [data, setData] = useState<VersionsResponse | null>(null)
  const [listError, setListError] = useState('')
  const [prompt, setPrompt] = useState('')
  const [phase, setPhase] = useState<Phase>('idle')
  const [translation, setTranslation] = useState('')
  // Включено по умолчанию: светлый товар на светлом фоне иначе теряется.
  const [boostContrast, setBoostContrast] = useState(true)
  /** Была ли добавка в последнем запросе: от этого зависит, что показать под переводом. */
  const [hintSent, setHintSent] = useState(false)
  const [createError, setCreateError] = useState('')
  const [publishing, setPublishing] = useState(false)
  const [notice, setNotice] = useState('')

  const product = products.find((p) => p.id === productId)!
  const busy = phase !== 'idle' || publishing

  const handleError = useCallback(
    (err: unknown): string => {
      if (err instanceof StudioApiError && err.status === 401) onAuthError('Ключ не подошёл. Введите его ещё раз.')
      return errorText(err)
    },
    [onAuthError],
  )

  useEffect(() => {
    const controller = new AbortController()
    studioApi
      .versions(apiKey, productId, controller.signal)
      .then(setData)
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === 'AbortError') return
        setListError(handleError(err))
      })
    return () => controller.abort()
  }, [apiKey, productId, handleError])

  const create = async (e: FormEvent) => {
    e.preventDefault()
    const text = prompt.trim()
    if (text === '' || busy) return
    const forProduct = productId
    setCreateError('')
    setNotice('')
    setTranslation('')
    setHintSent(false)
    setPhase('translating')
    try {
      // 1. Перевод показываем сразу, не дожидаясь картинки.
      const { english } = await studioApi.translate(apiKey, text)
      setTranslation(english)
      setHintSent(boostContrast)
      setPhase('generating')
      // 2. В модель уходит именно то, что показано: перевод и, если включено, добавка про контраст.
      const promptEn = boostContrast ? `${english} ${CONTRAST_HINT}` : english
      const version = await studioApi.generate(apiKey, { productId: forProduct, promptRu: text, promptEn })
      setData((d) => (d ? { ...d, versions: [version, ...d.versions] } : d))
      setNotice('Новая версия готова.')
    } catch (err) {
      setCreateError(handleError(err))
    } finally {
      setPhase('idle')
    }
  }

  const publish = async (versionId: string | null) => {
    setPublishing(true)
    setNotice('')
    setCreateError('')
    try {
      const { live } = await studioApi.setLive(apiKey, { productId, versionId })
      setData((d) => (d ? { ...d, live } : d))
      setNotice(live === null ? 'На сайте снова исходное фото.' : 'Фото заменено на сайте.')
    } catch (err) {
      setCreateError(handleError(err))
    } finally {
      setPublishing(false)
    }
  }

  const check = async (versionId: string) => {
    try {
      return (await studioApi.check(apiKey, { productId, versionId })).answers
    } catch (err) {
      handleError(err) // неверный ключ возвращает на вход
      throw err
    }
  }

  return (
    <div className="studio-grid">
      <form className="studio-form" onSubmit={create}>
        <div className="field">
          <label htmlFor="studio-product">Товар</label>
          <select
            id="studio-product"
            value={productId}
            disabled={busy}
            onChange={(e) => {
              setProductId(e.target.value)
              // Версии другого товара загрузит эффект выше; до тех пор старые не показываем.
              setData(null)
              setListError('')
              setTranslation('')
              setCreateError('')
              setNotice('')
            }}
          >
            {(Object.keys(CATEGORIES) as (keyof typeof CATEGORIES)[]).map((category) => (
              <optgroup key={category} label={CATEGORIES[category]}>
                {products
                  .filter((p) => p.category === category)
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
              </optgroup>
            ))}
          </select>
        </div>

        <div className="field">
          <label htmlFor="studio-prompt">Промпт (по-русски)</label>
          <textarea
            id="studio-prompt"
            value={prompt}
            maxLength={MAX_PROMPT_CHARS}
            rows={4}
            placeholder="Например: поставь игрушку на белый фон, мягкий студийный свет, без теней"
            onChange={(e) => setPrompt(e.target.value)}
          />
          <p className="muted studio-counter">
            {prompt.length} / {MAX_PROMPT_CHARS}
          </p>
        </div>

        <label className="studio-check">
          <input type="checkbox" checked={boostContrast} disabled={busy} onChange={(e) => setBoostContrast(e.target.checked)} />
          <span>
            Усилить контраст товара
            <small className="muted">К промпту добавится фраза, чтобы товар был в резком фокусе и не сливался с фоном, бородой или мехом.</small>
          </span>
        </label>

        <button type="submit" className="btn btn-primary btn-lg" disabled={busy || prompt.trim() === ''}>
          {phase === 'translating' ? 'Перевожу…' : phase === 'generating' ? 'Создаю фото…' : 'Создать'}
        </button>

        {(translation || phase === 'translating') && (
          <div className="studio-translation" aria-live="polite">
            <p className="studio-label">Перевод на английский — его получит модель</p>
            <p lang="en">{translation || 'Перевожу…'}</p>
            {hintSent && (
              <>
                <p className="studio-label studio-label-gap">Добавлено для контраста</p>
                <p lang="en">{CONTRAST_HINT}</p>
              </>
            )}
          </div>
        )}
        {phase === 'generating' && <p className="muted" role="status">Модель редактирует фото, это занимает до минуты.</p>}
        {createError && (
          <p className="studio-error" role="alert">
            {createError}
          </p>
        )}
        {notice && (
          <p className="studio-notice" role="status">
            {notice}
          </p>
        )}
      </form>

      <section className="studio-results" aria-label={`Фото товара «${product.name}»`}>
        <h2>{product.name}</h2>
        {listError ? (
          <p className="studio-error" role="alert">
            {listError}
          </p>
        ) : data === null ? (
          <p className="muted">Загружаю версии…</p>
        ) : (
          <>
            <div className="photo-grid">
              <PhotoCard
                product={product}
                title="Исходное фото"
                imageUrl={product.image ?? ''}
                isLive={data.live === null}
                busy={busy}
                onPublish={() => publish(null)}
              />
              {data.versions.map((version, index) => (
                <PhotoCard
                  key={version.id}
                  product={product}
                  title={`Версия ${data.versions.length - index}`}
                  imageUrl={version.url}
                  isLive={data.live === version.id}
                  version={version}
                  busy={busy}
                  onPublish={() => publish(version.id)}
                  onCheck={() => check(version.id)}
                />
              ))}
            </div>
            {data.versions.length === 0 && <p className="muted">Версий пока нет. Напишите промпт и нажмите «Создать».</p>}
          </>
        )}
      </section>
    </div>
  )
}

export default function Studio() {
  const { theme, toggle } = useTheme()
  const [apiKey, setApiKey] = useState(readSavedKey)
  const [gateError, setGateError] = useState('')

  useEffect(() => {
    document.title = 'Фотостудия — Снежинка'
  }, [])

  const login = (key: string) => {
    saveKey(key)
    setGateError('')
    setApiKey(key)
  }
  const logout = useCallback((message = '') => {
    saveKey('')
    setApiKey('')
    setGateError(message)
  }, [])

  return (
    <>
      <header className="site-header">
        <div className="container header-row">
          <a className="logo" href="/" aria-label="Снежинка — в магазин">
            <LogoMark />
            <span>Снежинка</span>
          </a>
          <div className="header-actions">
            <a className="btn btn-ghost studio-back" href="/">
              В магазин
            </a>
            {apiKey && (
              <button type="button" className="btn btn-ghost" onClick={() => logout()}>
                Выйти
              </button>
            )}
            <ThemeToggle theme={theme} onToggle={toggle} />
          </div>
        </div>
      </header>
      <main className="container studio">
        {apiKey ? (
          <>
            <h1>Фотостудия</h1>
            <p className="muted studio-lead">Выберите товар, опишите по-русски, что изменить, — модель отредактирует исходное фото.</p>
            <Workspace apiKey={apiKey} onAuthError={logout} />
          </>
        ) : (
          <KeyGate initialError={gateError} onSubmit={login} />
        )}
      </main>
    </>
  )
}
