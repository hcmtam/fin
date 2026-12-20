import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { View } from '@/lib/densityGrid'
import { bucket } from '@/lib/obisTileFiles'
import { tileKey, tilesFor } from '@/lib/obisTiles'
import { useObis } from './useObis'

// One record at the middle of every tile asked for, so each tile has something in it.
const record = (url: string) => {
  const wkt = new URL(url).searchParams.get('geometry')!
  const [w, s, e, n] = (wkt.match(/-?[\d.]+/g)!.map(Number) as number[]).filter((_, i) => i === 0 || i === 1 || i === 2 || i === 5)
  const lon = (w! + e!) / 2
  const lat = (s! + n!) / 2
  return { id: `${lon},${lat}`, decimalLongitude: lon, decimalLatitude: lat, eventDate: '2020-07-01' }
}
// The pre-built files: one sighting, filed under its tile at every level, as the build script does.
const STATIC = bucket([{ id: 'x', decimalLongitude: -123.5, decimalLatitude: 48, eventDate: '2020-07-01' }])
// The pre-built index the stub serves, or null for "the files were not built" (a 404).
let served: { taken: string; total: number; tiles: string[]; years?: [number, number] } | null = null
const fetcher = vi.fn(async (url: string) => {
  if (url.endsWith('/obis-tiles/index.json')) return served ? { ok: true, json: async () => served } : { ok: false, status: 404, json: async () => null }
  if (url.includes('/obis-tiles/')) {
    const key = url.split('/obis-tiles/')[1]!.replace('.json', '')
    return { ok: true, json: async () => STATIC.get(key) ?? [] }
  }
  return { ok: true, json: async () => ({ results: [record(url)] }) }
})
const calls = (part: string) => fetcher.mock.calls.filter(([u]) => u.includes(part)).length
const obisCalls = () => calls('api.obis.org')

// Level-5 tiles are 11.25° wide, with a row edge at 48.92°N and a column edge at 123.75°W:
// these two views over the Salish Sea straddle the column edge, so they share the same two tiles
const SALISH: View = [-124, 47.5, -123, 48.5]
const NUDGED: View = [-124.3, 47.6, -123.3, 48.6]
// far enough east to need one new tile
const EAST: View = [-112, 47.5, -111, 48.5]

const settle = async () => {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(500)
  })
}

describe('useObis, live OBIS tiles (no pre-built files)', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    fetcher.mockClear()
    served = null
    vi.stubGlobal('fetch', fetcher)
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('the test views cover the tiles described above', () => {
    expect(tilesFor(SALISH)).toHaveLength(2)
    expect(tilesFor(NUDGED)).toEqual(tilesFor(SALISH))
    expect(tilesFor(EAST)).toHaveLength(1)
  })

  it('asks for the tiles a view needs, once the map rests', async () => {
    const { result } = renderHook(({ v }) => useObis(true, v), { initialProps: { v: SALISH } })
    expect(obisCalls()).toBe(0)
    await settle()
    expect(obisCalls()).toBe(2)
    expect(result.current.status).toBe('ready')
  })

  it('a pan within the tiles it holds asks for nothing', async () => {
    const { rerender, result } = renderHook(({ v }) => useObis(true, v), { initialProps: { v: SALISH } })
    await settle()
    rerender({ v: NUDGED })
    await settle()
    expect(obisCalls()).toBe(2)
    expect(result.current.status).toBe('ready')
  })

  it('moving on asks only for the tiles it does not hold yet', async () => {
    const { rerender } = renderHook(({ v }) => useObis(true, v), { initialProps: { v: SALISH } })
    await settle()
    rerender({ v: EAST })
    await settle()
    expect(obisCalls()).toBe(3)
    rerender({ v: SALISH })
    await settle()
    expect(obisCalls()).toBe(3)
  })

  it('shows only the records inside the view', async () => {
    const { result } = renderHook(({ v }) => useObis(true, v), { initialProps: { v: SALISH } })
    await settle()
    // the two tile-centre records are far outside this small view
    expect(result.current.result?.sightings.features).toHaveLength(0)
    expect(result.current.result?.total).toBe(0)
  })

  it('reports that the records are live', async () => {
    const { result } = renderHook(({ v }) => useObis(true, v), { initialProps: { v: SALISH } })
    await settle()
    expect(result.current.taken).toBeNull()
  })

  it('asks for nothing while the source is not shown', async () => {
    renderHook(() => useObis(false, SALISH))
    await settle()
    expect(fetcher).not.toHaveBeenCalled()
  })
})

describe('useObis, pre-built tile files', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    fetcher.mockClear()
    served = { taken: '2026-12-15T06:00:00Z', total: 1, tiles: [...STATIC.keys()] }
    vi.stubGlobal('fetch', fetcher)
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('reads the index once and one file per tile, never OBIS', async () => {
    const { result, rerender } = renderHook(({ v }) => useObis(true, v), { initialProps: { v: SALISH } })
    await settle()
    // SALISH covers 5/4/11 and 5/5/11; only 5/5/11 holds the sighting, so only it is in the index
    expect(calls('/obis-tiles/index.json')).toBe(1)
    expect(calls('/obis-tiles/5/')).toBe(1)
    expect(obisCalls()).toBe(0)
    expect(result.current.status).toBe('ready')
    expect(result.current.result?.sightings.features).toHaveLength(1)
    rerender({ v: NUDGED })
    await settle()
    expect(calls('/obis-tiles/')).toBe(2)
  })

  it('a sighting held both in a tile and in a coarser parent shows once', async () => {
    const EAST_HALF: View = [-123.5, 47.5, -123, 48.5] // only 5/5/11
    const WIDE: View = [-155, 30, -95, 62] // too many level-5 tiles: steps down to level 4
    expect(tilesFor(EAST_HALF).map(tileKey)).toEqual(['5/5/11'])
    expect(tilesFor(WIDE).map(tileKey)).toContain('4/2/5')
    const { result, rerender } = renderHook(({ v }) => useObis(true, v), { initialProps: { v: EAST_HALF } })
    await settle()
    rerender({ v: WIDE })
    await settle()
    // back to both halves: 5/5/11 is held itself, 5/4/11 only through its parent 4/2/5
    rerender({ v: SALISH })
    await settle()
    expect(result.current.result?.sightings.features).toHaveLength(1)
  })

  it('reports when the tiles were made', async () => {
    const { result } = renderHook(({ v }) => useObis(true, v), { initialProps: { v: SALISH } })
    expect(result.current.taken).toBeUndefined()
    await settle()
    expect(result.current.taken).toBe('2026-12-15T06:00:00Z')
  })

  it('a failed index load is retried on the next view, not taken as "no files"', async () => {
    let failNext = true
    const flaky = vi.fn(async (url: string) => {
      if (url.endsWith('/obis-tiles/index.json') && failNext) {
        failNext = false
        throw new TypeError('network')
      }
      return fetcher(url)
    })
    vi.stubGlobal('fetch', flaky)
    const { rerender, result } = renderHook(({ v }) => useObis(true, v), { initialProps: { v: SALISH } })
    await settle()
    expect(result.current.status).toBe('ready') // this view falls back to live OBIS
    rerender({ v: EAST })
    await settle()
    expect(calls('/obis-tiles/index.json')).toBe(1) // the retry, through the stub
    expect(result.current.taken).toBe('2026-12-15T06:00:00Z')
  })

  it("gives the whole data set's years, not the view's, so moving the map never changes them", async () => {
    served = { ...served!, years: [1758, 2026] }
    const { result, rerender } = renderHook(({ v }) => useObis(true, v), { initialProps: { v: SALISH } })
    await settle()
    expect(result.current.result?.years).toEqual([1758, 2026]) // the view itself only has 2020
    rerender({ v: EAST }) // no records here
    await settle()
    expect(result.current.result?.total).toBe(0)
    expect(result.current.result?.years).toEqual([1758, 2026])
  })

  it('without years in the index, keeps the widest range seen, even in a view with no records', async () => {
    const { result, rerender } = renderHook(({ v }) => useObis(true, v), { initialProps: { v: SALISH } })
    await settle()
    expect(result.current.result?.years).toEqual([2020, 2020])
    rerender({ v: EAST })
    await settle()
    expect(result.current.result?.years).toEqual([2020, 2020])
  })

  it('a view with no tiles in the index is empty and asks for nothing', async () => {
    const { result } = renderHook(({ v }) => useObis(true, v), { initialProps: { v: EAST } })
    await settle()
    expect(calls('/obis-tiles/5/')).toBe(0)
    expect(obisCalls()).toBe(0)
    expect(result.current.status).toBe('ready')
    expect(result.current.result?.total).toBe(0)
  })
})
