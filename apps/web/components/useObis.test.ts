import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { View } from '@/lib/densityGrid'
import { tilesFor } from '@/lib/obisTiles'
import { useObis } from './useObis'

// One record at the middle of every tile asked for, so each tile has something in it.
const record = (url: string) => {
  const wkt = new URL(url).searchParams.get('geometry')!
  const [w, s, e, n] = (wkt.match(/-?[\d.]+/g)!.map(Number) as number[]).filter((_, i) => i === 0 || i === 1 || i === 2 || i === 5)
  const lon = (w! + e!) / 2
  const lat = (s! + n!) / 2
  return { id: `${lon},${lat}`, decimalLongitude: lon, decimalLatitude: lat, eventDate: '2020-07-01' }
}
const fetcher = vi.fn(async (url: string) => ({ ok: true, json: async () => ({ results: [record(url)] }) }))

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

describe('useObis by tiles', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    fetcher.mockClear()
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
    expect(fetcher).not.toHaveBeenCalled()
    await settle()
    expect(fetcher).toHaveBeenCalledTimes(2)
    expect(result.current.status).toBe('ready')
  })

  it('a pan within the tiles it holds asks for nothing', async () => {
    const { rerender, result } = renderHook(({ v }) => useObis(true, v), { initialProps: { v: SALISH } })
    await settle()
    rerender({ v: NUDGED })
    await settle()
    expect(fetcher).toHaveBeenCalledTimes(2)
    expect(result.current.status).toBe('ready')
  })

  it('moving on asks only for the tiles it does not hold yet', async () => {
    const { rerender } = renderHook(({ v }) => useObis(true, v), { initialProps: { v: SALISH } })
    await settle()
    rerender({ v: EAST })
    await settle()
    expect(fetcher).toHaveBeenCalledTimes(3)
    rerender({ v: SALISH })
    await settle()
    expect(fetcher).toHaveBeenCalledTimes(3)
  })

  it('shows only the records inside the view', async () => {
    const { result } = renderHook(({ v }) => useObis(true, v), { initialProps: { v: SALISH } })
    await settle()
    // the two tile-centre records are far outside this small view
    expect(result.current.result?.sightings.features).toHaveLength(0)
    expect(result.current.result?.total).toBe(0)
  })

  it('asks for nothing while the source is not shown', async () => {
    renderHook(() => useObis(false, SALISH))
    await settle()
    expect(fetcher).not.toHaveBeenCalled()
  })
})
