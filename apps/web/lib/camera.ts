import { headAt, weekToT, type PathNode, type Season } from './year'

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

/** Zoom the map opens at and goes to for a month (ruler, cards, play): centred on the month's densest sightings. */
export const MONTH_ZOOM = 10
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

/** How far, as a share of the map's smaller side, a month's centre can be from the view's and not move it. */
export const KEEP_SHARE = 0.2

/**
 * Whether a month's new centre (in screen pixels) is close enough to the map's current centre that
 * the map stays put, so months whose dense area barely shifts don't nudge the view.
 */
export function closeToCenter(center: [number, number], next: [number, number], view: { w: number; h: number }, share = KEEP_SHARE): boolean {
  return Math.hypot(next[0] - center[0], next[1] - center[1]) < share * Math.min(view.w, view.h)
}

/** Grid cell for densestCenter, in degrees (about 11 by 7 km here); a 3x3 window fits a zoom-10 view. */
export const DENSE_CELL = 0.1

/**
 * Where most of a month's sightings are (of the visible groups, or naming none): the sightings are
 * counted in a DENSE_CELL grid, the 3x3 block of cells holding the most wins (so a cluster split by a
 * cell edge still counts as one), and the centre is the mean of the sightings in that block. A lone
 * far sighting can't pull it. Null when the month has no sightings.
 */
export function densestCenter(month: number, ids: string[], sightings: MonthSighting[], cell = DENSE_CELL): LngLat | null {
  const pts = sightings.filter((s) => s.m === month && (s.pod === null || ids.includes(s.pod))).map((s) => s.at)
  if (pts.length === 0) return null
  const key = (i: number, j: number) => `${i},${j}`
  const cellOf = ([x, y]: LngLat): [number, number] => [Math.floor(x / cell), Math.floor(y / cell)]
  const counts = new Map<string, number>()
  for (const p of pts) {
    const k = key(...cellOf(p))
    counts.set(k, (counts.get(k) ?? 0) + 1)
  }
  let best: [number, number] = cellOf(pts[0]!)
  let top = -1
  for (const p of pts) {
    const [i, j] = cellOf(p)
    for (let di = -1; di <= 1; di++)
      for (let dj = -1; dj <= 1; dj++) {
        let sum = 0
        for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) sum += counts.get(key(i + di + a, j + dj + b)) ?? 0
        if (sum > top) [top, best] = [sum, [i + di, j + dj]]
      }
  }
  const near = pts.filter((p) => {
    const [i, j] = cellOf(p)
    return Math.abs(i - best[0]) <= 1 && Math.abs(j - best[1]) <= 1
  })
  const [x, y] = near.reduce(([a, b], [c, d]) => [a + c, b + d], [0, 0])
  return [x / near.length, y / near.length]
}

/**
 * Where the map centres for time t: the orca icon on the path (the middle of the icons when several
 * paths are shown). Null when no shown track has a path.
 */
export function headCenter(nodes: Record<string, PathNode[]>, ids: string[], t: number): LngLat | null {
  const heads = ids.map((id) => headAt(nodes[id] ?? [], t)).filter((h): h is LngLat => h !== null)
  if (heads.length === 0) return null
  const [x, y] = heads.reduce(([a, b], [c, d]) => [a + c, b + d], [0, 0])
  return [x / heads.length, y / heads.length]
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
