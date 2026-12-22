import { lazy, Suspense } from 'react'
import App from './App.tsx'

// «Фотостудия» — страница владельца: её код загружается только на адресе /studio.
const Studio = lazy(() => import('./studio/Studio.tsx'))

export function Root() {
  if (location.pathname.replace(/\/+$/, '') === '/studio') {
    return (
      <Suspense fallback={null}>
        <Studio />
      </Suspense>
    )
  }
  return <App />
}
