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
  { name: 'Winter', color: '#8cc2ff' },
  { name: 'Spring', color: '#8fd18b' },
  { name: 'Summer', color: '#ffcf5a' },
  { name: 'Fall', color: '#ff8a5b' },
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

export function drawnSegments(
  nodes: PathNode[],
  t: number,
): { coords: [number, number][]; inferred: boolean }[] {
  const ns = sorted(nodes).filter((n) => weekToT(n.week) <= t)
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
    const next = sorted(nodes)[ns.length]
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

/** Ruler text: per-group counts when the data names groups, else the plain total. */
export function countLabel(c: MonthCount | undefined): string {
  if (!c) return ''
  const by = Object.entries(c.by)
  if (by.length === 0 || by.every(([, n]) => n === 0)) return c.all ? `${c.all} sightings` : ''
  return by.map(([id, n]) => `${id} ${n}`).join(' · ')
}
