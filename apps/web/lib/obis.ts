import type { View } from './densityGrid'
import type { SourceData } from './geo'
import { seasonOf } from './year'

/**
 * OBIS connector: the browser asks the OBIS occurrence API for the orca records inside the map's
 * view, as it moves. Each record comes back with its position and date, so the month ruler,
 * year filter, dots and heat grid all work as for the stored sources. https://api.obis.org
 */

export const OBIS_URL = 'https://api.obis.org/v3/occurrence'
export const OBIS_TAXON = 'Orcinus orca'
/** Records per view: OBIS returns them in id order, so a capped set is an even sample of the area. */
export const OBIS_MAX = 5000

export type ObisRecord = { id: string; decimalLongitude: number; decimalLatitude: number; eventDate?: string | null }
export type ObisResult = { sightings: SourceData['sightings']; years: [number, number] | null; total: number }

const r4 = (n: number) => Math.round(n * 1e4) / 1e4

/** The view as WKT (OBIS takes WKT or a geohash, not GeoJSON), clamped to valid degrees. */
export function viewWkt([w, s, e, n]: View): string {
  const W = r4(Math.max(-180, w))
  const E = r4(Math.min(180, e))
  const S = r4(Math.max(-90, s))
  const N = r4(Math.min(90, n))
  return `POLYGON((${W} ${S},${E} ${S},${E} ${N},${W} ${N},${W} ${S}))`
}

/** The occurrence query for a view: only the fields the map needs. */
export function obisUrl(view: View, size = OBIS_MAX): string {
  const q = new URLSearchParams({
    scientificname: OBIS_TAXON,
    geometry: viewWkt(view),
    fields: 'id,decimalLongitude,decimalLatitude,eventDate',
    size: String(size),
  })
  return `${OBIS_URL}?${q}`
}

/** "2019-07-10T19:20:25-07:00", "2019-07", "2019-07-01/2019-07-03" -> { y, m } (m 0-11), or null. */
export function eventYearMonth(date: string | null | undefined): { y: number; m: number } | null {
  const hit = date?.match(/^(\d{4})-(\d{2})/)
  if (!hit) return null
  const y = Number(hit[1])
  const m = Number(hit[2]) - 1
  return m >= 0 && m <= 11 ? { y, m } : null
}

/** The record's day as YYYY-MM-DD when its eventDate has one (a month-only date has none). */
const dayOf = (date: string | null | undefined) => {
  const day = date?.match(/^\d{4}-\d{2}-\d{2}/)?.[0]
  return day ? { d: day } : {}
}

/** OBIS records -> the map's sightings; records with no usable date or position are left out. */
export function toSightings(records: ObisRecord[]): Omit<ObisResult, 'total'> {
  let years: [number, number] | null = null
  const features: SourceData['sightings']['features'] = []
  for (const r of records) {
    const at = eventYearMonth(r.eventDate)
    if (!at || !Number.isFinite(r.decimalLongitude) || !Number.isFinite(r.decimalLatitude)) continue
    years = years ? [Math.min(years[0], at.y), Math.max(years[1], at.y)] : [at.y, at.y]
    features.push({
      type: 'Feature',
      properties: { m: at.m, y: at.y, s: seasonOf(at.m), pod: null, ...dayOf(r.eventDate) },
      geometry: { type: 'Point', coordinates: [r.decimalLongitude, r.decimalLatitude] },
    })
  }
  return { sightings: { type: 'FeatureCollection', features }, years }
}

/** Fetch the orca records in a view. Throws on a network or API error; pass a signal to cancel. */
export async function fetchObis(view: View, opts: { signal?: AbortSignal; fetcher?: typeof fetch } = {}): Promise<ObisResult> {
  const res = await (opts.fetcher ?? fetch)(obisUrl(view), { signal: opts.signal })
  if (!res.ok) throw new Error(`OBIS answered ${res.status}`)
  const body = (await res.json()) as { total?: number; results?: ObisRecord[] }
  const records = body.results ?? []
  return { ...toSightings(records), total: body.total ?? records.length }
}
