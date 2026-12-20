import type { View } from './densityGrid'
import type { SourceData } from './geo'
import { seasonOf } from './year'

/**
 * OBIS connector: the browser asks the OBIS occurrence API for orca records, tile by tile as the
 * map moves (obisTiles.ts). Each record comes back with its position and date, so the month
 * ruler, year filter, dots and heat grid all work as for the stored sources. https://api.obis.org
 */

export const OBIS_URL = 'https://api.obis.org/v3/occurrence'
export const OBIS_TAXON = 'Orcinus orca'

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

export type Years = [number, number]

/** The range covering both; either alone when the other is null. */
export function widenYears(a: Years | null, b: Years | null): Years | null {
  if (!a) return b
  if (!b) return a
  return [Math.min(a[0], b[0]), Math.max(a[1], b[1])]
}

/** First and last year of the records the map can place in a month (as toSightings reads them). */
export function yearsOf(records: ObisRecord[]): Years | null {
  let years: Years | null = null
  for (const r of records) {
    const at = eventYearMonth(r.eventDate)
    if (at) years = widenYears(years, [at.y, at.y])
  }
  return years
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

/**
 * The About dialog's line on OBIS: when the pre-built tiles were made (ISO time), that the records
 * come live from OBIS (null: no pre-built files), or nothing before OBIS was first shown (undefined).
 */
export function obisNote(taken: string | null | undefined): string | null {
  if (taken === undefined) return null
  if (taken === null) return 'OBIS data fetched live'
  const day = new Date(taken).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
  return `OBIS data as of ${day}`
}
