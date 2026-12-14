import { weekToT, type PathNode, type Season } from './year'

export type LngLat = [number, number]
export type Bounds = [LngLat, LngLat]
export type Padding = { top: number; bottom: number; left: number; right: number }
export type Camera = { bounds: Bounds; padding: Padding; duration: number }

/** Per-season framing, from the approved preview's SEASONS[].bounds. */
export const seasonBounds: Record<Season, Bounds> = {
  0: [[-125.6, 44.0], [-122.0, 49.0]],
  1: [[-125.4, 44.1], [-123.0, 48.7]],
  2: [[-123.9, 48.15], [-122.75, 49.1]],
  3: [[-123.6, 47.2], [-122.2, 49.1]],
}

/** Equal on opposite sides, so the framed data sits in the centre of the map. */
export const paddingFor = (viewport: { w: number }): Padding => {
  const x = viewport.w > 720 ? 120 : 40
  const y = viewport.w > 720 ? 150 : 170
  return { top: y, bottom: y, left: x, right: x }
}

/** Framing for some bounds; reduced motion jumps. */
export function cameraOn(bounds: Bounds, viewport: { w: number }, reducedMotion: boolean): Camera {
  return { bounds, padding: paddingFor(viewport), duration: reducedMotion ? 0 : 1800 }
}

export const cameraFor = (season: Season, viewport: { w: number }, reducedMotion: boolean): Camera =>
  cameraOn(seasonBounds[season], viewport, reducedMotion)

/** Zoom the map goes to for a month (ruler, cards, play): centred on that month's data. */
export const MONTH_ZOOM = 8
/** Middle of a box; the padding is symmetric, so this sits in the middle of the free space. */
export const centerOf = ([[w, s], [e, n]]: Bounds): LngLat => [(w + e) / 2, (s + n) / 2]

/** Smallest box the camera frames, in degrees, so one sighting doesn't zoom in to street level. */
export const MIN_SPAN = 0.3

/** Box round some points, grown to MIN_SPAN around its centre; null when there are none. */
export function boundsOf(points: LngLat[], minSpan = MIN_SPAN): Bounds | null {
  if (points.length === 0) return null
  let [w, s] = points[0]!
  let [e, n] = points[0]!
  for (const [x, y] of points) {
    w = Math.min(w, x)
    e = Math.max(e, x)
    s = Math.min(s, y)
    n = Math.max(n, y)
  }
  const grow = (lo: number, hi: number): [number, number] => {
    const pad = Math.max(0, minSpan - (hi - lo)) / 2
    return [lo - pad, hi + pad]
  }
  ;[w, e] = grow(w, e)
  ;[s, n] = grow(s, n)
  return [[w, s], [e, n]]
}

export type MonthSighting = { m: number; pod: string | null; at: LngLat }

/**
 * Where the shown source was in a month: its sightings that month (of the visible groups, or
 * naming none) and its path nodes that fall in the month. Null when the month has neither.
 */
export function monthBounds(month: number, nodes: Record<string, PathNode[]>, ids: string[], sightings: MonthSighting[]): Bounds | null {
  const pts: LngLat[] = []
  for (const s of sightings) if (s.m === month && (s.pod === null || ids.includes(s.pod))) pts.push(s.at)
  for (const id of ids)
    for (const n of nodes[id] ?? []) {
      const t = weekToT(n.week)
      if (t >= month && t < month + 1) pts.push([n.lon, n.lat])
    }
  return boundsOf(pts)
}

export const prefersReducedMotion = (): boolean =>
  typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

/**
 * Where one pod was: its path nodes and sightings in the month, or over the whole year when it
 * has none that month. Null when the pod has no data at all.
 */
export function podBounds(month: number, id: string, nodes: Record<string, PathNode[]>, sightings: MonthSighting[]): Bounds | null {
  const own = sightings.filter((s) => s.pod === id)
  const all: LngLat[] = [...(nodes[id] ?? []).map((n): LngLat => [n.lon, n.lat]), ...own.map((s) => s.at)]
  return monthBounds(month, nodes, [id], own) ?? boundsOf(all)
}
