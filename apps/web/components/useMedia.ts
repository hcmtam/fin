import { useCallback, useSyncExternalStore } from 'react'

export const REDUCED = '(prefers-reduced-motion: reduce)'

/** Whether a media query matches, kept up to date; false on the server and where there is no matchMedia. */
export function useMedia(query: string): boolean {
  const subscribe = useCallback(
    (fn: () => void) => {
      const m = window.matchMedia?.(query)
      m?.addEventListener('change', fn)
      return () => m?.removeEventListener('change', fn)
    },
    [query],
  )
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia?.(query).matches ?? false,
    () => false,
  )
}
