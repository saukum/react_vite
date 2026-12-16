import { MoonIcon, SunIcon } from './Icons.tsx'
import type { Theme } from '../theme/useTheme.ts'

export function ThemeToggle({ theme, onToggle }: { theme: Theme; onToggle: () => void }) {
  const toDark = theme === 'light'
  return (
    <button
      type="button"
      className="icon-btn theme-btn"
      onClick={onToggle}
      aria-label={toDark ? 'Включить тёмную тему' : 'Включить светлую тему'}
      title={toDark ? 'Тёмная тема' : 'Светлая тема'}
    >
      {toDark ? <MoonIcon /> : <SunIcon />}
    </button>
  )
}
