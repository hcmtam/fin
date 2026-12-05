import type { FeatureCollection, Point } from 'geojson'
import pg from 'pg'
import { SOURCES, TRACK_ID } from './sources'
import type { MonthCount, PathNode, Season } from './year'
import { seasonOf } from './year'

/** Everything one subscription contributes to the map and ruler. */
export type SourceData = {
  /** the database holds rows for this source */
  connected: boolean
  /** paths by group id, or by TRACK_ID for a source that names no groups */
  nodes: Record<string, PathNode[]>
  sightings: FeatureCollection<Point, { m: number; s: Season; pod: string | null }>
  counts: MonthCount[]
  /** first and last year of its sightings; null when it has none */
  years: [number, number] | null
}

export type StoryGeo = { sources: Record<string, SourceData> }

const emptySource = (groupIds: string[]): SourceData => ({
  connected: false,
  nodes: {},
  sightings: { type: 'FeatureCollection', features: [] },
  counts: Array.from({ length: 12 }, () => ({ all: 0, by: Object.fromEntries(groupIds.map((g) => [g, 0])) })),
  years: null,
})

export async function getStoryGeo(url: string | undefined = process.env.DATABASE_URL): Promise<StoryGeo> {
  if (!url) throw new Error('DATABASE_URL is not set')
  const client = new pg.Client({ connectionString: url })
  await client.connect()
  try {
    const sources: Record<string, SourceData> = {}
    for (const s of SOURCES) sources[s.id] = emptySource(s.groups.map((g) => g.id))

    // Named-pod paths come from the mock source (the only one with pods today).
    const nodeRows = await client.query(
      `select pod, week::int as week, n::int as n, ST_X(geom) as lon, ST_Y(geom) as lat
         from geo.path_nodes order by pod, week, n`,
    )
    const mock = sources.mock!
    for (const r of nodeRows.rows) (mock.nodes[r.pod] ??= []).push({ pod: r.pod, week: r.week, n: r.n, lon: r.lon, lat: r.lat })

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
              ST_X(geom) as lon, ST_Y(geom) as lat
         from geo.sightings order by observed_at, source_id`,
    )
    for (const r of sRows.rows) {
      const src = sources[r.source as string]
      if (!src) continue // a source with no subscription entry
      src.connected = true
      const y = r.y as number
      src.years = src.years ? [Math.min(src.years[0], y), Math.max(src.years[1], y)] : [y, y]
      const pod = (r.pod ?? null) as string | null
      const c = src.counts[r.m]!
      c.all++
      if (pod && pod in c.by) c.by[pod]!++
      src.sightings.features.push({
        type: 'Feature',
        properties: { m: r.m, s: seasonOf(r.m), pod },
        geometry: { type: 'Point', coordinates: [r.lon, r.lat] },
      })
    }
    if (!Object.values(sources).some((s) => s.connected)) throw new Error('No path data: run `bun run etl` first (no sightings)')
    return { sources }
  } finally {
    await client.end()
  }
}
