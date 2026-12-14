import { SEASONS } from './year'

/**
 * The heat map and dot colours, set in Edit Styles and saved in this browser. (Path colours are
 * the pod and track colours, in podColors.) The heat map's five colours keep fixed opacities, so
 * empty cells stay faint whatever colour is picked.
 */

export const STYLE_COLORS_KEY = 'fin.styleColors.v1'
const HEX = /^#[0-9a-f]{6}$/i

export const HEAT_STEPS = ['empty', 'low', 'mid', 'high', 'top'] as const
export type HeatStep = (typeof HEAT_STEPS)[number]
export type HeatColors = Record<HeatStep, string>
export const HEAT_NAMES: Record<HeatStep, string> = { empty: 'None', low: 'Low', mid: 'Mid', high: 'High', top: 'Most' }
const HEAT_ALPHA: Record<HeatStep, number> = { empty: 0.35, low: 0.6, mid: 0.8, high: 0.92, top: 1 }

export const HEAT_PRESETS: Record<string, HeatColors> = {
  Blues: { empty: '#173461', low: '#1e5aaa', mid: '#388bfd', high: '#79c0ff', top: '#e3f2ff' },
  Teal: { empty: '#0f3a3a', low: '#137a74', mid: '#2cb5a8', high: '#7fe0d3', top: '#e6fffb' },
  Magma: { empty: '#2a1446', low: '#6a1f78', mid: '#c2386b', high: '#f68a4b', top: '#fff3b0' },
  Greens: { empty: '#16331c', low: '#2a6b35', mid: '#4fa65a', high: '#9be08f', top: '#f0ffe8' },
}

/** Dot colour per season, in SEASONS order (Winter, Spring, Summer, Fall). */
export type DotColors = [string, string, string, string]

export type StyleColors = { heat: HeatColors; dots: DotColors }
export const DEFAULT_STYLE_COLORS: StyleColors = {
  heat: HEAT_PRESETS.Blues!,
  dots: SEASONS.map((s) => s.color) as DotColors,
}

const rgba = (hex: string, a: number) => {
  const n = parseInt(hex.slice(1), 16)
  return a === 1 ? hex : `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`
}
/** The five heat colours with their opacities, empty cell first. */
export const heatStops = (heat: HeatColors): string[] => HEAT_STEPS.map((k) => rgba(heat[k], HEAT_ALPHA[k]))
export const heatGradient = (heat: HeatColors, dir = '90deg') => `linear-gradient(${dir}, ${heatStops(heat).join(', ')})`

/** Saved colours over the defaults; anything that is not a hex colour is ignored. */
export function loadStyleColors(): StyleColors {
  const out: StyleColors = { heat: { ...DEFAULT_STYLE_COLORS.heat }, dots: [...DEFAULT_STYLE_COLORS.dots] }
  try {
    const saved = JSON.parse(localStorage.getItem(STYLE_COLORS_KEY) ?? '{}') as Partial<Record<'heat' | 'dots', unknown>>
    const heat = saved?.heat as Record<string, unknown> | undefined
    if (heat && typeof heat === 'object')
      for (const k of HEAT_STEPS) if (typeof heat[k] === 'string' && HEX.test(heat[k] as string)) out.heat[k] = heat[k] as string
    if (Array.isArray(saved?.dots))
      saved.dots.slice(0, 4).forEach((c, i) => {
        if (typeof c === 'string' && HEX.test(c)) out.dots[i] = c
      })
  } catch {}
  return out
}

// --- React binding: one cached snapshot per saved value, so renders stay stable ---
let cachedRaw: string | null | undefined
let cached: StyleColors = DEFAULT_STYLE_COLORS
const listeners = new Set<() => void>()

export function styleColorsSnapshot(): StyleColors {
  let raw: string | null = null
  try {
    raw = localStorage.getItem(STYLE_COLORS_KEY)
  } catch {}
  if (raw !== cachedRaw) {
    cachedRaw = raw
    cached = loadStyleColors()
  }
  return cached
}
export const styleColorsServerSnapshot = () => DEFAULT_STYLE_COLORS

export function subscribeStyleColors(fn: () => void): () => void {
  listeners.add(fn)
  window.addEventListener('storage', fn)
  return () => {
    listeners.delete(fn)
    window.removeEventListener('storage', fn)
  }
}

/** Save new colours and tell every subscriber. */
export function saveStyleColors(next: StyleColors) {
  try {
    localStorage.setItem(STYLE_COLORS_KEY, JSON.stringify(next))
  } catch {}
  listeners.forEach((fn) => fn())
}
export function resetStyleColors() {
  try {
    localStorage.removeItem(STYLE_COLORS_KEY)
  } catch {}
  listeners.forEach((fn) => fn())
}
