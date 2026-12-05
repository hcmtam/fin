import { afterAll, beforeAll, expect, test, vi } from 'vitest'
import { pool } from '../../../etl/src/db'
import { loadLand, loadSightings } from '../../../etl/src/load'
import { migrate } from '../../../etl/src/migrate'
import { refreshPaths } from '../../../etl/src/paths'
import { mockAdapter } from '../../../etl/src/sources/mock'
import { getStoryGeo, type StoryGeo } from './geo'

// Own database on the test container: the etl package's tests drop schema geo in `orca`
// and `bun run test` runs both packages in parallel.
const ADMIN = 'postgres://fin:fin@localhost:5441/orca'
const URL = 'postgres://fin:fin@localhost:5441/orca_web'
const p = pool(URL)
let g: StoryGeo

beforeAll(async () => {
  const admin = pool(ADMIN)
  try {
    await admin.query('create database orca_web')
  } catch (e) {
    if ((e as { code?: string }).code !== '42P04') throw e
  } finally {
    await admin.end()
  }
  await p.query('drop schema if exists geo cascade')
  await migrate(p)
  await loadLand(p)
  await loadSightings(p, mockAdapter().fetch({ from: new Date('2019-01-01T00:00:00Z'), to: new Date('2025-01-01T00:00:00Z') }))
  await refreshPaths(p)
  g = await getStoryGeo(URL)
}, 120_000)
afterAll(() => p.end())

test('the mock source has J, K and L paths with numeric fields', () => {
  const mock = g.sources.mock!
  expect(mock.connected).toBe(true)
  for (const pod of ['J', 'K', 'L']) {
    expect(mock.nodes[pod]!.length).toBeGreaterThan(1)
    expect(typeof mock.nodes[pod]![0]!.n).toBe('number')
  }
})

test('each source counts its own sightings by month, per group where named', () => {
  const mock = g.sources.mock!
  expect(mock.counts).toHaveLength(12)
  expect(mock.counts.some((c) => c.by.J! > 0)).toBe(true)
  expect(mock.sightings.features.every((f) => f.properties.m >= 0 && f.properties.m <= 11)).toBe(true)
  expect(mock.counts.reduce((n, c) => n + c.all, 0)).toBe(mock.sightings.features.length)
  const [from, to] = mock.years!
  expect(from).toBeGreaterThanOrEqual(2019)
  expect(to).toBeLessThanOrEqual(2024)
  expect(from).toBeLessThanOrEqual(to)
})

test('sources with no rows are listed but not connected', () => {
  for (const id of ['gbif', 'obis', 'orcanet', 'museum']) {
    expect(g.sources[id]!.connected).toBe(false)
    expect(g.sources[id]!.sightings.features).toHaveLength(0)
    expect(g.sources[id]!.years).toBeNull()
  }
})

test('GBIF rows and its routed track form their own source, apart from the mock dots', async () => {
  await p.query(
    `insert into geo.sightings(source, source_id, observed_at, ecotype, pod, count, geom)
     values ('gbif', 'g-1', '2024-06-10T00:00:00Z', null, null, null, ST_SetSRID(ST_MakePoint(-123.2, 48.5), 4326)),
            ('gbif', 'g-2', '2023-06-11T00:00:00Z', null, null, null, ST_SetSRID(ST_MakePoint(-123.3, 48.6), 4326));
     insert into geo.track_nodes(track, seq, week, n, inferred, geom) values
       ('G', 0, 10, 3, false, ST_SetSRID(ST_MakePoint(-123.2, 48.5), 4326)),
       ('G', 1, 10.6, 0, true, ST_SetSRID(ST_MakePoint(-123.1, 48.6), 4326)),
       ('G', 2, 12, 4, true, ST_SetSRID(ST_MakePoint(-123.0, 48.7), 4326))`,
  )
  try {
    const r = await getStoryGeo(URL)
    const gbif = r.sources.gbif!
    expect(gbif.connected).toBe(true)
    expect(gbif.sightings.features).toHaveLength(2)
    expect(gbif.counts[5]).toEqual({ all: 2, by: {} })
    expect(gbif.years).toEqual([2023, 2024])
    expect(gbif.nodes.G?.map((n) => [n.week, n.n, n.inferred])).toEqual([
      [10, 3, false],
      [10.6, 0, true],
      [12, 4, true],
    ])
    expect(r.sources.mock!.sightings.features.length).toBe(g.sources.mock!.sightings.features.length)
  } finally {
    await p.query(`delete from geo.sightings where source = 'gbif'; delete from geo.track_nodes`)
  }
})

test('rows from a source with no subscription entry are left out', async () => {
  await p.query(
    `insert into geo.sightings(source, source_id, observed_at, ecotype, pod, count, geom)
     values ('test', 'real-1', '2024-06-01T00:00:00Z', 'resident', 'J', 1, ST_SetSRID(ST_MakePoint(-123.2, 48.5), 4326))`,
  )
  try {
    const r = await getStoryGeo(URL)
    expect(r.sources.test).toBeUndefined()
    expect(r.sources.mock!.counts[5]!.all).toBe(g.sources.mock!.counts[5]!.all)
  } finally {
    await p.query(`delete from geo.sightings where source = 'test'`)
  }
})

test('throws when DATABASE_URL is not set', async () => {
  vi.stubEnv('DATABASE_URL', '')
  try {
    await expect(getStoryGeo()).rejects.toThrow('DATABASE_URL is not set')
  } finally {
    vi.unstubAllEnvs()
  }
})

test('throws a helpful error when no path data is loaded', async () => {
  const admin = pool(ADMIN)
  try {
    await admin.query('create database orca_web_empty')
  } catch (e) {
    if ((e as { code?: string }).code !== '42P04') throw e
  } finally {
    await admin.end()
  }
  const ep = pool('postgres://fin:fin@localhost:5441/orca_web_empty')
  try {
    await ep.query('drop schema if exists geo cascade')
    await migrate(ep)
    await expect(getStoryGeo('postgres://fin:fin@localhost:5441/orca_web_empty')).rejects.toThrow(/bun run etl/)
  } finally {
    await ep.end()
  }
}, 60_000)
