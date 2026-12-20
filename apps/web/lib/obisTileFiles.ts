import { cellRange } from './densityGrid'
import type { ObisRecord } from './obis'
import { TILE_LEVEL, tileKey, type Tile } from './obisTiles'

/**
 * OBIS as pre-built tile files (scripts/obis-tiles.ts): every orca record, filed once per level
 * under the tile that holds it, on the same grid the app asks OBIS by (obisTiles.ts). The site
 * ships them as public/obis-tiles/{g}/{x}/{y}.json, so visitors share one copy instead of each
 * asking OBIS.
 */

/** One record in a tile file: position and date (YYYY-MM-DD, or shorter when OBIS has less). */
export type TileRow = [lon: number, lat: number, date: string]
/**
 * public/obis-tiles/index.json: when the files were built, which tiles have records, and the first
 * and last year of the whole set (missing from files built before it was added).
 */
export type TileIndex = { taken: string; total: number; tiles: string[]; years?: [number, number] | null }

const MAX_LAT = 85.05 // the edge of the Web Mercator grid

/** The level-g tile a point is in, clamped onto the grid. */
export function tileOf(lon: number, lat: number, g: number): Tile {
  const last = 2 ** g - 1
  const y = Math.max(-MAX_LAT, Math.min(MAX_LAT, lat))
  const [x0, y0] = cellRange([lon, y, lon, y], g)
  const clamp = (v: number) => Math.max(0, Math.min(last, v))
  return { g, x: clamp(x0), y: clamp(y0) }
}

/** Records filed by tile key at every level 0..maxLevel; records with no position or date are left out. */
export function bucket(records: ObisRecord[], maxLevel = TILE_LEVEL): Map<string, TileRow[]> {
  const out = new Map<string, TileRow[]>()
  for (const r of records) {
    const { decimalLongitude: lon, decimalLatitude: lat, eventDate } = r
    if (!eventDate || !Number.isFinite(lon) || !Number.isFinite(lat)) continue
    const row: TileRow = [lon, lat, eventDate.slice(0, 10)]
    for (let g = 0; g <= maxLevel; g++) {
      const k = tileKey(tileOf(lon, lat, g))
      const list = out.get(k)
      if (list) list.push(row)
      else out.set(k, [row])
    }
  }
  return out
}

/** Fewest records a real OBIS orca answer has (about 38k in December 2026): below this, OBIS is broken. */
export const MIN_TOTAL = 30000

/**
 * Throws unless OBIS reported a plausible total and at least 90% of it came back: a weekly build
 * must never publish an empty or partial set (the failed build keeps the live site as it was).
 */
export function checkComplete(fetched: number, total: number): void {
  if (!Number.isFinite(total) || total < MIN_TOTAL) throw new Error(`OBIS reported ${total} records (expected at least ${MIN_TOTAL}); refusing to write`)
  if (fetched < 0.9 * total) throw new Error(`OBIS gave ${fetched} of ${total} records; refusing to write a partial set`)
}
