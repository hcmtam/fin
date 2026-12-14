import type { FeatureCollection, Point } from 'geojson'
import pg from 'pg'
import { inatId } from './inat'
import { dataMode, sourcesFor, type DataMode } from './dataMode'
import { TRACK_ID, type SourceInfo } from './sources'
import type { MonthCount, PathNode, Season } from './year'
import { seasonOf } from './year'

/** Everything one subscription contributes to the map and ruler. */
export type SourceData = {
  /** the database holds rows for this source */
  connected: boolean
  /** paths by group id, or by TRACK_ID for a source that names no groups */
  nodes: Record<string, PathNode[]>
  sightings: FeatureCollection<Point, SightingProps>
  counts: MonthCount[]
  /** first and last year of its sightings; null when it has none */
  years: [number, number] | null
}

/**
 * One sighting's dot: month (0-11), year, season and pod; d is its date (YYYY-MM-DD) when known,
 * inat its iNaturalist observation number when it is one (its photos load when the dot is clicked).
 */
export type SightingProps = { m: number; y: number; s: Season; pod: string | null; d?: string; inat?: number }

/** What a build offers: the sources to pick from (in order) and the stored data of each. */
export type StoryGeo = { list: SourceInfo[]; sources: Record<string, SourceData> }

const withInat = (id: number | null) => (id === null ? {} : { inat: id })

const emptySource = (groupIds: string[]): SourceData => ({
  connected: false,
  nodes: {},
  sightings: { type: 'FeatureCollection', features: [] },
  counts: Array.from({ length: 12 }, () => ({ all: 0, by: Object.fromEntries(groupIds.map((g) => [g, 0])) })),
  years: null,
})

/**
 * Reads the stored sources of this build's data mode. Rows of any other source (the mock rows,
 * in a real build) are never read, so they never reach the page. Offered: each stored source
 * with rows, and every live source.
 */
export async function getStoryGeo(url: string | undefined = process.env.DATABASE_URL, mode: DataMode = dataMode()): Promise<StoryGeo> {
  if (!url) throw new Error('DATABASE_URL is not set')
  const all = sourcesFor(mode)
  const stored = all.filter((s) => !s.live).map((s) => s.id)
  const client = new pg.Client({ connectionString: url })
  await client.connect()
  try {
    const sources: Record<string, SourceData> = {}
    for (const s of all) if (!s.live) sources[s.id] = emptySource(s.groups.map((g) => g.id))

    // Named-pod paths come from the mock source (the only one with pods today).
    const mock = sources.mock
    if (mock) {
      const nodeRows = await client.query(
        `select pod, week::int as week, n::int as n, ST_X(geom) as lon, ST_Y(geom) as lat
           from geo.path_nodes order by pod, week, n`,
      )
      for (const r of nodeRows.rows) (mock.nodes[r.pod] ??= []).push({ pod: r.pod, week: r.week, n: r.n, lon: r.lon, lat: r.lat })
    }

    // GBIF names no pods: one track routed through its sightings.
    const trackRows = await client.query(
      `select week, n, inferred, ST_X(geom) as lon, ST_Y(geom) as lat
         from geo.track_nodes where track = 'G' order by seq`,
    )
    if (trackRows.rows.length > 1)
      sources.gbif!.nodes[TRACK_ID] = trackRows.rows.map((r) => ({
        pod: TRACK_ID,
        week: r.week,
        n: r.n,
        inferred: r.inferred,
        lon: r.lon,
        lat: r.lat,
      }))

    const sRows = await client.query(
      `select extract(month from observed_at)::int - 1 as m, extract(year from observed_at)::int as y, pod, source,
              to_char(observed_at, 'YYYY-MM-DD') as d, source_id, ST_X(geom) as lon, ST_Y(geom) as lat
         from geo.sightings where source = any($1) order by observed_at, source_id`,
      [stored],
    )
    for (const r of sRows.rows) {
      const src = sources[r.source as string]
      if (!src) continue
      src.connected = true
      const y = r.y as number
      src.years = src.years ? [Math.min(src.years[0], y), Math.max(src.years[1], y)] : [y, y]
      const pod = (r.pod ?? null) as string | null
      const c = src.counts[r.m]!
      c.all++
      if (pod && pod in c.by) c.by[pod]!++
      src.sightings.features.push({
        type: 'Feature',
        properties: { m: r.m, y, s: seasonOf(r.m), pod, d: r.d as string, ...withInat(inatId(r.source_id as string)) },
        geometry: { type: 'Point', coordinates: [r.lon, r.lat] },
      })
    }
    if (!Object.values(sources).some((s) => s.connected))
      throw new Error(`No sightings for a ${mode} build (${stored.join(', ')}): run \`bun run etl\` first`)
    return { list: all.filter((s) => s.live || sources[s.id]!.connected), sources }
  } finally {
    await client.end()
  }
}
