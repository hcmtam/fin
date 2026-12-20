/**
 * Build the OBIS tile files: page through every OBIS orca record (about 39k, a few requests), file
 * them by tile (lib/obisTileFiles.ts) and write public/obis-tiles/{g}/{x}/{y}.json plus
 * index.json. Run from apps/web before `next build`: bun run obis:tiles
 * Exits 1 on any OBIS error or a download well short of OBIS's total, so a bad run never
 * replaces the published files.
 */
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { OBIS_TAXON, OBIS_URL, yearsOf, type ObisRecord } from '../lib/obis'
import { bucket, checkComplete, type TileIndex } from '../lib/obisTileFiles'

const PAGE = 10000
const MAX_PAGES = 10
const OUT = join(dirname(fileURLToPath(import.meta.url)), '../public/obis-tiles')

const records: ObisRecord[] = []
let after: string | undefined
let total = 0
for (let p = 0; p < MAX_PAGES; p++) {
  const q = new URLSearchParams({ scientificname: OBIS_TAXON, fields: 'id,decimalLongitude,decimalLatitude,eventDate', size: String(PAGE) })
  if (after) q.set('after', after)
  const res = await fetch(`${OBIS_URL}?${q}`)
  if (!res.ok) throw new Error(`OBIS answered ${res.status}`)
  const body = (await res.json()) as { total: number; results: ObisRecord[] }
  total = body.total
  records.push(...body.results)
  console.log(`page ${p + 1}: ${records.length} / ${total}`)
  if (body.results.length < PAGE) break
  after = body.results[body.results.length - 1]!.id
}
checkComplete(records.length, total)

const tiles = bucket(records)
rmSync(OUT, { recursive: true, force: true })
let bytes = 0
for (const [key, rows] of tiles) {
  const file = join(OUT, `${key}.json`)
  mkdirSync(dirname(file), { recursive: true })
  const json = JSON.stringify(rows)
  writeFileSync(file, json)
  bytes += json.length
}
const index: TileIndex = { taken: new Date().toISOString(), total, tiles: [...tiles.keys()].sort(), years: yearsOf(records) }
writeFileSync(join(OUT, 'index.json'), JSON.stringify(index))
console.log(`wrote ${tiles.size} tiles from ${records.length} records, ${Math.round(bytes / 1024)} kB`)
