import { useCallback, useSyncExternalStore } from 'react'
import { formatHash, parseHash, type Route } from '@/lib/route'

const subscribe = (cb: () => void) => {
  window.addEventListener('hashchange', cb)
  return () => window.removeEventListener('hashchange', cb)
}
const getHash = () => window.location.hash

export type Navigate = (r: Route, opts?: { replace?: boolean }) => void

export function useRoute(): [Route, Navigate] {
  const hash = useSyncExternalStore(subscribe, getHash, () => '')
  const navigate = useCallback<Navigate>((r, opts) => {
    if (opts?.replace) {
      // replaceState does not fire hashchange, so notify subscribers by hand
      window.history.replaceState(null, '', formatHash(r))
      window.dispatchEvent(new HashChangeEvent('hashchange'))
    } else {
      window.location.hash = formatHash(r)
    }
  }, [])
  return [parseHash(hash), navigate]
}
