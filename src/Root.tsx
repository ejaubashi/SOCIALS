import { lazy, Suspense, useSyncExternalStore } from 'react'
import App from './App.tsx'

const Lab = lazy(() => import('./lab/Lab.tsx'))

const onHash = (cb: () => void) => {
  addEventListener('hashchange', cb)
  return () => removeEventListener('hashchange', cb)
}

export default function Root() {
  const lab = useSyncExternalStore(onHash, () => location.hash.startsWith('#lab'))
  return lab ? (
    <Suspense>
      <Lab />
    </Suspense>
  ) : (
    <App />
  )
}
