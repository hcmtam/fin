import { centerOf, densestCenter, headCenter, monthBounds, seasonBounds, type Bounds, type LngLat, type MonthSighting } from './camera'
import type { SourceData } from './geo'
import { seasonOf, type PathNode, type Season } from './year'

/** The month at year time t (0 to 11). */
export const monthAt = (t: number) => Math.max(0, Math.min(11, Math.floor(t)))

/** What the map shows: the tracks in drawing order, their path nodes, the sightings and the tracks switched off. */
export type MonthData = {
  tracks: { id: string }[]
  nodes: Record<string, PathNode[]>
  sightings: SourceData['sightings']
  hidden: string[]
}

export const monthSightings = (sightings: SourceData['sightings']): MonthSighting[] =>
  sightings.features.map((f) => ({ m: f.properties.m, pod: f.properties.pod, at: f.geometry.coordinates as LngLat }))

const shownIds = ({ tracks, hidden }: MonthData) => tracks.map((x) => x.id).filter((id) => !hidden.includes(id))

/** The shown sightings and path in the month at t; the season's box when it has none. */
export function monthFrame(d: MonthData, t: number): Bounds {
  const m = monthAt(t)
  return monthBounds(m, d.nodes, shownIds(d), monthSightings(d.sightings)) ?? seasonBounds[seasonOf(m) as Season]
}

/**
 * A month's centre: where most of its visible sightings are (the densest cluster); else, for a month
 * with none, the orca icon at mid-month, or the middle of the month's data (or the season's box).
 */
export function monthCenter(d: MonthData, t: number): LngLat {
  const m = monthAt(t)
  const ids = shownIds(d)
  return densestCenter(m, ids, monthSightings(d.sightings)) ?? headCenter(d.nodes, ids, m + 0.5) ?? centerOf(monthFrame(d, t))
}
