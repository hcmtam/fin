import { POD_COLORS, type Track } from './year'

export const PODS_COLORS_KEY = 'fin.podColors.v1'
const HEX = /^#[0-9a-f]{6}$/i

/** Pod colours saved in this browser (set from Settings), over the defaults. */
export function loadPodColors(): Record<Track, string> {
  const colors = { ...POD_COLORS }
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(PODS_COLORS_KEY) ?? '{}')
    if (saved && typeof saved === 'object')
      for (const pod of Object.keys(colors) as Track[]) {
        const c = (saved as Record<string, unknown>)[pod]
        if (typeof c === 'string' && HEX.test(c)) colors[pod] = c
      }
  } catch {}
  return colors
}

// --- React binding: one cached snapshot per saved value, so renders stay stable ---
let cachedRaw: string | null | undefined
let cached: Record<Track, string> = POD_COLORS
const listeners = new Set<() => void>()

export function podColorsSnapshot(): Record<Track, string> {
  let raw: string | null = null
  try {
    raw = localStorage.getItem(PODS_COLORS_KEY)
  } catch {}
  if (raw !== cachedRaw) {
    cachedRaw = raw
    cached = loadPodColors()
  }
  return cached
}
export const podColorsServerSnapshot = () => POD_COLORS

/** Re-read after Settings saves new colours (also fires for other tabs via 'storage'). */
export function subscribePodColors(fn: () => void): () => void {
  listeners.add(fn)
  window.addEventListener('storage', fn)
  return () => {
    listeners.delete(fn)
    window.removeEventListener('storage', fn)
  }
}
export const notifyPodColorsChanged = () => listeners.forEach((fn) => fn())
