/**
 * The data subscriptions the visitor can switch between. Each source names its own groups
 * (pods, matrilines...) or none; a source with no groups is drawn as one track, id TRACK_ID.
 * A source counts as connected once the database holds rows for it.
 */
export type Group = { id: string; name: string; family: string; color: string }
export type SourceInfo = {
  id: string
  name: string
  color: string
  groups: Group[]
  /** footer on the story cards while this source is shown ('' for none) */
  badge: string
}

/** The single track of a source that names no groups. 'G' keeps the colour key it had. */
export const TRACK_ID = 'G'

const SRKW = 'Southern Resident'

export const SOURCES: SourceInfo[] = [
  {
    id: 'mock',
    name: 'Illustrative',
    color: '#ffffff',
    badge: 'Illustrative data',
    groups: [
      { id: 'J', name: 'J pod', family: SRKW, color: '#ffffff' },
      { id: 'K', name: 'K pod', family: SRKW, color: '#ff6f9a' },
      { id: 'L', name: 'L pod', family: SRKW, color: '#b28cff' },
    ],
  },
  { id: 'gbif', name: 'GBIF', color: '#4fd1c5', badge: 'Sightings: GBIF', groups: [] },
  { id: 'obis', name: 'OBIS', color: '#8cc2ff', badge: '', groups: [] },
  { id: 'orcanet', name: 'Orca Network', color: '#ffcf5a', badge: '', groups: [] },
  { id: 'museum', name: 'The Whale Museum', color: '#ff8a5b', badge: '', groups: [] },
]

/** The tracks a source draws: one per group, or its single sightings track. */
export const tracksOf = (s: SourceInfo): { id: string; color: string }[] =>
  s.groups.length ? s.groups.map((g) => ({ id: g.id, color: g.color })) : [{ id: TRACK_ID, color: s.color }]
