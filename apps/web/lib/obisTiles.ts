import { cellRange, latOf, lonOf, type View } from './densityGrid'
import { OBIS_TAXON, OBIS_URL, viewWkt, type ObisRecord } from './obis'
import type { TileIndex, TileRow } from './obisTileFiles'

/**
 * OBIS by fixed tiles: the view is split into tiles on the map's tile grid; each tile is asked for
 * once, in full (paged past the 5,000 limit), and kept. A small pan only asks for the new tiles.
 * Zoomed far out, a coarser level is used so a view never needs more than MAX_TILES requests.
 */

/** The usual tile level: tiles about 11° wide. */
export const TILE_LEVEL = 5
/** Most tiles one view may ask for; past that the level steps down. */
export const MAX_TILES = 24
/** Records per page; OBIS pages on with `after` (the last record's id). */
export const PAGE = 5000
/** Safety stop for one tile. */
export const MAX_PAGES = 30

export type Tile = { g: number; x: number; y: number }
export const tileKey = (t: Tile) => `${t.g}/${t.x}/${t.y}`

/** The tiles covering a view, at TILE_LEVEL or coarser, so there are at most MAX_TILES. */
export function tilesFor(view: View, level = TILE_LEVEL, max = MAX_TILES): Tile[] {
  for (let g = level; g >= 0; g--) {
    const last = 2 ** g - 1
    const [x0, y0, x1, y1] = cellRange(view, g).map((v) => Math.max(0, Math.min(last, v))) as [number, number, number, number]
    const n = (x1 - x0 + 1) * (y1 - y0 + 1)
    if (n > max && g > 0) continue
    const out: Tile[] = []
    for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) out.push({ g, x, y })
    return out
  }
  return [{ g: 0, x: 0, y: 0 }]
}

/** A tile's area as a view: [west, south, east, north]. */
export const tileView = ({ g, x, y }: Tile): View => [lonOf(x, g), latOf(y + 1, g), lonOf(x + 1, g), latOf(y, g)]

/** The tile's parents, nearest first: a cached parent already holds all of its records. */
export function ancestors({ g, x, y }: Tile): Tile[] {
  const out: Tile[] = []
  for (let k = 1; k <= g; k++) out.push({ g: g - k, x: x >> k, y: y >> k })
  return out
}

export function pageUrl(t: Tile, after?: string): string {
  const q = new URLSearchParams({
    scientificname: OBIS_TAXON,
    geometry: viewWkt(tileView(t)),
    fields: 'id,decimalLongitude,decimalLatitude,eventDate',
    size: String(PAGE),
  })
  if (after) q.set('after', after)
  return `${OBIS_URL}?${q}`
}

/** Every record in a tile, page by page. requests = pages asked for. */
export async function fetchTile(t: Tile, opts: { signal?: AbortSignal; fetcher?: typeof fetch } = {}): Promise<{ records: ObisRecord[]; requests: number }> {
  const records: ObisRecord[] = []
  let after: string | undefined
  let requests = 0
  for (let p = 0; p < MAX_PAGES; p++) {
    const res = await (opts.fetcher ?? fetch)(pageUrl(t, after), { signal: opts.signal })
    requests++
    if (!res.ok) throw new Error(`OBIS answered ${res.status}`)
    const body = (await res.json()) as { results?: ObisRecord[] }
    const page = body.results ?? []
    records.push(...page)
    if (page.length < PAGE) break
    after = page[page.length - 1]!.id
  }
  return { records, requests }
}

/**
 * The pre-built tiles' index (scripts/obis-tiles.ts), or null when the files were not built (a 404,
 * as in local dev). Any other failure throws, so the caller can try again rather than settle on live OBIS.
 */
export async function loadIndex(base: string, fetcher: typeof fetch = fetch): Promise<TileIndex | null> {
  const res = await fetcher(`${base}/obis-tiles/index.json`)
  if (res.status === 404) return null
  if (!res.ok) throw new Error(`tile index answered ${res.status}`)
  const index = (await res.json()) as TileIndex
  if (!Array.isArray(index?.tiles)) throw new Error('tile index is malformed')
  return index
}

/** A tile from the pre-built files: a tile not in the index has no records and costs no request. */
export async function fetchStaticTile(
  t: Tile,
  base: string,
  index: TileIndex,
  fetcher: typeof fetch = fetch,
  signal?: AbortSignal,
): Promise<{ records: ObisRecord[]; requests: number }> {
  const key = tileKey(t)
  if (!index.tiles.includes(key)) return { records: [], requests: 0 }
  const res = await fetcher(`${base}/obis-tiles/${key}.json`, { signal })
  if (!res.ok) throw new Error(`tile ${key} answered ${res.status}`)
  const rows = (await res.json()) as TileRow[]
  return {
    records: rows.map(([lon, lat, date], i) => ({ id: `${key}#${i}`, decimalLongitude: lon, decimalLatitude: lat, eventDate: date })),
    requests: 1,
  }
}

/** Drop the oldest tiles (a Map keeps insertion order) until at most `keep` records are held, sparing `needed`. */
export function evict(cache: Map<string, ObisRecord[]>, keep: number, needed: Set<string>): void {
  let total = [...cache.values()].reduce((n, l) => n + l.length, 0)
  for (const [k, l] of cache) {
    if (total <= keep) break
    if (needed.has(k)) continue
    cache.delete(k)
    total -= l.length
  }
}

/** Records from several tiles, each once (a point on a shared edge can come back from both), inside the view. */
export function recordsInView(lists: ObisRecord[][], [w, s, e, n]: View): ObisRecord[] {
  const seen = new Set<string>()
  const out: ObisRecord[] = []
  for (const list of lists)
    for (const r of list) {
      if (seen.has(r.id)) continue
      seen.add(r.id)
      const { decimalLongitude: x, decimalLatitude: y } = r
      if (x >= w && x <= e && y >= s && y <= n) out.push(r)
    }
  return out
}

/** Run tasks with at most `limit` at once (browsers allow about 6 requests per host). */
export async function pool<T>(items: T[], limit: number, run: (item: T) => Promise<void>): Promise<void> {
  let next = 0
  const worker = async () => {
    while (next < items.length) await run(items[next++]!)
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker))
}
