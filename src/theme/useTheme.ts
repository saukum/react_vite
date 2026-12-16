import { useCallback, useEffect, useState } from 'react'

export type Theme = 'light' | 'dark'

const STORAGE_KEY = 'snezhinka-theme'
const THEME_COLORS: Record<Theme, string> = { light: '#f7f6f3', dark: '#0d0e12' }

/** Тему до первой отрисовки уже выставил скрипт в index.html — читаем её оттуда. */
function readInitial(): Theme {
  return document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light'
}

function hasSavedChoice(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY) !== null
  } catch {
    return false
  }
}

export function useTheme() {
  const [theme, setTheme] = useState<Theme>(readInitial)

  useEffect(() => {
    document.documentElement.dataset.theme = theme
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', THEME_COLORS[theme])
  }, [theme])

  // Пока пользователь сам не выбирал тему, следуем за системной.
  useEffect(() => {
    const media = matchMedia('(prefers-color-scheme: dark)')
    const onChange = (e: MediaQueryListEvent) => {
      if (!hasSavedChoice()) setTheme(e.matches ? 'dark' : 'light')
    }
    media.addEventListener('change', onChange)
    return () => media.removeEventListener('change', onChange)
  }, [])

  const toggle = useCallback(() => {
    const next: Theme = theme === 'dark' ? 'light' : 'dark'
    setTheme(next)
    try {
      localStorage.setItem(STORAGE_KEY, next)
    } catch {
      // Хранилище недоступно — тема действует до перезагрузки.
    }
  }, [theme])

  return { theme, toggle }
}
