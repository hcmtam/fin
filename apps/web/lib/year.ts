export type Pod = 'J' | 'K' | 'L'
/** A drawn path: one per pod, plus G, the route through real GBIF sightings (which name no pod). */
export type Track = Pod | 'G'
export type Season = 0 | 1 | 2 | 3
/**
 * A point on a path. week may be fractional for points along a routed hop. inferred, when set,
 * says whether the hop into this point bridges missing weeks; otherwise a week gap > 1 decides.
 */
export type PathNode = { pod: string; week: number; n: number; lon: number; lat: number; inferred?: boolean }

export const POD_COLORS: Record<Track, string> = { J: '#ffffff', K: '#ff6f9a', L: '#b28cff', G: '#4fd1c5' }

export const SEASONS: { name: 'Winter' | 'Spring' | 'Summer' | 'Fall'; color: string }[] = [
  // the "Hot signal" neon palette: sky blue, chartreuse, sun, scarlet
  { name: 'Winter', color: '#00b3ff' },
  { name: 'Spring', color: '#7dff00' },
  { name: 'Summer', color: '#ffcc00' },
  { name: 'Fall', color: '#ff2a00' },
]

export const MAX_T = 11.999

export const weekToT = (week: number): number => ((week - 0.5) / 52) * 12

/** month 0 = Jan ... 11 = Dec */
export function seasonOf(month: number): Season {
  const m = ((Math.floor(month) % 12) + 12) % 12
  if (m === 11 || m <= 1) return 0
  if (m <= 4) return 1
  if (m <= 7) return 2
  return 3
}

export const clampT = (t: number): number => Math.min(MAX_T, Math.max(0, t))

/** The year loops: after Dec comes Jan. t in [0, 12). */
export const wrapT = (t: number): number => {
  const w = ((t % 12) + 12) % 12
  return w >= 12 ? 0 : w
}

/** Signed shortest way round the loop from a to b, in [-6, 6). */
export const loopDelta = (a: number, b: number): number => wrapT(b - a + 6) - 6

export const tapeOffset = (t: number, tickWidth: number): number => -t * tickWidth

const sorted = (nodes: PathNode[]): PathNode[] =>
  nodes.every((n, i) => i === 0 || nodes[i - 1].week <= n.week)
    ? nodes
    : [...nodes].sort((a, b) => a.week - b.week)

export function headAt(nodes: PathNode[], t: number): [number, number] | null {
  if (nodes.length === 0) return null
  const ns = sorted(nodes)
  const first = ns[0]
  const last = ns[ns.length - 1]
  if (t <= weekToT(first.week)) return [first.lon, first.lat]
  if (t >= weekToT(last.week)) return [last.lon, last.lat]
  for (let i = 0; i < ns.length - 1; i++) {
    const a = ns[i]
    const b = ns[i + 1]
    const ta = weekToT(a.week)
    const tb = weekToT(b.week)
    if (t >= ta && t <= tb) {
      const f = tb === ta ? 0 : (t - ta) / (tb - ta)
      return [a.lon + (b.lon - a.lon) * f, a.lat + (b.lat - a.lat) * f]
    }
  }
  return [last.lon, last.lat]
}

const gapInto = (a: PathNode, b: PathNode) => b.inferred ?? b.week - a.week > 1

/** The months of t's season: Winter is [11, 0, 1] (Dec, Jan, Feb). */
export function seasonMonths(t: number): number[] {
  const s = seasonOf(t)
  return Array.from({ length: 12 }, (_, m) => m).filter((m) => seasonOf(m) === s)
}

/** Where t's season starts on the loop: Spring 2, Summer 5, Fall 8, Winter 11 (Dec). */
export const seasonStart = (t: number): number => [11, 2, 5, 8][seasonOf(t)]!

/**
 * The path drawn at time t, as solid and inferred runs. With `from` (a season's start), only the
 * stretch from there to t is drawn, joined to the last point before it; a start after t wraps
 * round the year end (Winter in Jan: Dec, then Jan).
 */
export function drawnSegments(
  nodes: PathNode[],
  t: number,
  from?: number,
): { coords: [number, number][]; inferred: boolean }[] {
  const all = sorted(nodes)
  const at = (n: PathNode) => weekToT(n.week)
  let ns: PathNode[]
  if (from === undefined) ns = all.filter((n) => at(n) <= t)
  else {
    const wrap = from > t
    ns = wrap ? [...all.filter((n) => at(n) >= from), ...all.filter((n) => at(n) <= t)] : all.filter((n) => at(n) >= from && at(n) <= t)
    const lead = all.filter((n) => at(n) < from).at(-1)
    if (lead && ns[0] !== lead) ns = [lead, ...ns]
  }
  const head = headAt(nodes, t)
  if (ns.length === 0 || !head) return []
  const segs: { coords: [number, number][]; inferred: boolean }[] = []
  let cur: { coords: [number, number][]; inferred: boolean } | null = null
  for (let i = 1; i < ns.length; i++) {
    const a = ns[i - 1]
    const b = ns[i]
    const inferred = gapInto(a, b)
    if (!cur || cur.inferred !== inferred) {
      cur = { coords: [[a.lon, a.lat]], inferred }
      segs.push(cur)
    }
    cur.coords.push([b.lon, b.lat])
  }
  const last = ns[ns.length - 1]
  const [hx, hy] = head
  if (hx !== last.lon || hy !== last.lat) {
    // head lies on the segment toward the next node; its gap decides inferred
    const next = all[all.indexOf(last) + 1]
    const inferred = next ? gapInto(last, next) : false
    if (!cur || cur.inferred !== inferred) {
      cur = { coords: [[last.lon, last.lat]], inferred }
      segs.push(cur)
    }
    cur.coords.push([hx, hy])
  }
  return segs
}

/** Sightings in one month: all of them, and per group for the records that name one. */
export type MonthCount = { all: number; by: Record<string, number> }

