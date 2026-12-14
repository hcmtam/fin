/**
 * The real data subscriptions. Each source names its own groups (pods, matrilines...) or none; a
 * source with no groups is drawn as one track, id TRACK_ID. A stored source is offered once the
 * database holds rows for it; a live one is always offered. The illustrative (mock) source lives
 * apart, in sources.mock.ts, and only development and preview builds include it (lib/dataMode).
 */
export type Group = { id: string; name: string; family: string; color: string }
export type SourceInfo = {
  id: string
  name: string
  color: string
  groups: Group[]
  /** footer on the story cards while this source is shown ('' for none) */
  badge: string
  /** fetched by the browser as the map moves, not stored in the database */
  live?: boolean
}

/** The single track of a source that names no groups. 'G' keeps the colour key it had. */
export const TRACK_ID = 'G'

export const SOURCES: SourceInfo[] = [
  { id: 'gbif', name: 'GBIF', color: '#4fd1c5', badge: 'Sightings: GBIF', groups: [] },
  { id: 'obis', name: 'OBIS', color: '#8cc2ff', badge: '', groups: [], live: true },
]

/** The tracks a source draws: one per group, or its single sightings track. */
export const tracksOf = (s: SourceInfo): { id: string; color: string }[] =>
  s.groups.length ? s.groups.map((g) => ({ id: g.id, color: g.color })) : [{ id: TRACK_ID, color: s.color }]
