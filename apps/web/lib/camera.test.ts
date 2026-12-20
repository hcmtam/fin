import { describe, expect, it } from 'vitest'
import { MONTH_ZOOM, boundsOf, cameraFor, centerOf, closeToCenter, densestCenter, KEEP_SHARE, headCenter, monthBounds, podBounds, seasonBounds } from './camera'
import { headAt, weekToT, type PathNode } from './year'

describe('cameraFor', () => {
  it('desktop: full-duration flight, padded evenly so the data is centred', () => {
    const c = cameraFor(2, { w: 1280 }, false)
    expect(c.duration).toBe(1800)
    expect(c.padding).toEqual({ top: 150, bottom: 150, left: 120, right: 120 })
    expect(c.bounds).toEqual(seasonBounds[2])
  })

  it('mobile + reduced motion: instant jump, padded evenly', () => {
    const c = cameraFor(2, { w: 400 }, true)
    expect(c.duration).toBe(0)
    expect(c.padding).toEqual({ top: 170, bottom: 170, left: 40, right: 40 })
  })

  it('720 is still mobile (desktop is w > 720)', () => {
    expect(cameraFor(0, { w: 720 }, false).padding.left).toBe(40)
    expect(cameraFor(0, { w: 721 }, false).padding.left).toBe(120)
  })
})

describe('seasonBounds', () => {
  it('matches the preview values', () => {
    expect(seasonBounds).toEqual({
      0: [[-125.6, 44.0], [-122.0, 49.0]],
      1: [[-125.4, 44.1], [-123.0, 48.7]],
      2: [[-123.9, 48.15], [-122.75, 49.1]],
      3: [[-123.6, 47.2], [-122.2, 49.1]],
    })
  })
})

describe('boundsOf', () => {
  it('is null with no points', () => {
    expect(boundsOf([])).toBeNull()
  })
  it('boxes the points', () => {
    expect(boundsOf([[-124, 48], [-123, 49.5], [-123.5, 47]])).toEqual([[-124, 47], [-123, 49.5]])
  })
  it('grows a single point to the minimum span', () => {
    const b = boundsOf([[-123, 48.5]])!
    expect(b[0][0]).toBeCloseTo(-123.15)
    expect(b[1][0]).toBeCloseTo(-122.85)
    expect(b[0][1]).toBeCloseTo(48.35)
    expect(b[1][1]).toBeCloseTo(48.65)
  })
})

describe('monthBounds', () => {
  // week 22.5 is t = 5.07 (June); week 30 is July
  const node = (week: number, lon: number, lat: number): PathNode => ({ pod: 'G', week, n: 1, lon, lat })
  const nodes = { G: [node(22.5, -123, 48), node(23, -124, 49), node(30, -110, 30)], J: [node(22.5, -100, 20)] }
  const sightings = [
    { m: 5, pod: null, at: [-125, 48.5] as [number, number] },
    { m: 6, pod: null, at: [-90, 10] as [number, number] },
    { m: 5, pod: 'K', at: [-80, 10] as [number, number] },
  ]

  it('frames the month\'s sightings and path nodes of the shown tracks', () => {
    expect(monthBounds(5, nodes, ['G'], sightings)).toEqual([[-125, 48], [-123, 49]])
  })

  it('leaves out other months and hidden groups', () => {
    const b = monthBounds(5, nodes, ['G'], sightings)!
    expect(b[0][0]).toBeGreaterThan(-126)
    expect(b[1][1]).toBeLessThan(50)
  })

  it('is null for a month with no data', () => {
    expect(monthBounds(0, nodes, ['G'], [])).toBeNull()
  })
})

describe('month camera', () => {
  it('centres on the middle of the box at zoom 10', () => {
    expect(MONTH_ZOOM).toBe(10)
    expect(centerOf([[-124, 48], [-122, 49]])).toEqual([-123, 48.5])
  })
})

describe('podBounds', () => {
  const node = (pod: string, week: number, lon: number, lat: number): PathNode => ({ pod, week, n: 1, lon, lat })
  // week 22.5 is June (month 5); week 30 is July
  const nodes = { J: [node('J', 22.5, -123, 48), node('J', 30, -110, 30)], K: [node('K', 22.5, -100, 20)] }
  const sightings = [
    { m: 5, pod: 'J', at: [-124, 49] as [number, number] },
    { m: 5, pod: null, at: [-130, 40] as [number, number] },
    { m: 5, pod: 'K', at: [-80, 10] as [number, number] },
  ]

  it("frames only that pod's path and sightings in the month", () => {
    expect(podBounds(5, 'J', nodes, sightings)).toEqual([[-124, 48], [-123, 49]])
  })

  it('falls back to the whole year when the pod has nothing that month', () => {
    expect(podBounds(8, 'J', nodes, sightings)).toEqual([[-124, 30], [-110, 49]])
  })

  it('is null for a pod with no data at all', () => {
    expect(podBounds(5, 'L', nodes, sightings)).toBeNull()
  })
})

describe('headCenter', () => {
  const node = (pod: string, week: number, lon: number, lat: number): PathNode => ({ pod, week, n: 3, lon, lat })
  const nodes = {
    G: [node('G', 1, -124, 48), node('G', 3, -122, 50)],
    K: [node('K', 1, -123, 49), node('K', 3, -123, 49)],
  }

  it("is the orca icon's position on the path at t", () => {
    const t = weekToT(2) // halfway from week 1 to week 3
    expect(headCenter(nodes, ['G'], t)).toEqual(headAt(nodes.G, t))
    expect(headCenter(nodes, ['G'], t)).toEqual([-123, 49])
  })

  it('is the middle of the icons when several paths are shown, skipping hidden ones', () => {
    const t = weekToT(1)
    expect(headCenter(nodes, ['G', 'K'], t)).toEqual([-123.5, 48.5])
    expect(headCenter(nodes, ['K'], t)).toEqual([-123, 49])
  })

  it('is null when no shown track has a path', () => {
    expect(headCenter(nodes, [], 0)).toBeNull()
    expect(headCenter({ G: [] }, ['G'], 0)).toBeNull()
  })
})

describe('densestCenter', () => {
  const at = (m: number, lon: number, lat: number, pod: string | null = null) => ({ m, pod, at: [lon, lat] as [number, number] })

  it("is the middle of the month's busiest cluster, not pulled by a far outlier", () => {
    const s = [at(1, -123.0, 48.5), at(1, -123.02, 48.52), at(1, -123.04, 48.5), at(1, -125.5, 50)]
    const c = densestCenter(1, [], s)!
    expect(c[0]).toBeCloseTo(-123.02)
    expect(c[1]).toBeCloseTo(48.5067, 3)
  })

  it('picks the bigger of two clusters and ignores other months', () => {
    const s = [at(2, -124, 49), at(2, -124.01, 49), at(2, -122.5, 47.5), at(2, -122.51, 47.5), at(2, -122.52, 47.51), at(3, -124, 49), at(3, -124, 49)]
    const c = densestCenter(2, [], s)!
    expect(c[0]).toBeCloseTo(-122.51)
    expect(c[1]).toBeCloseTo(47.5033, 3)
  })

  it('keeps a cluster split across a cell edge together', () => {
    const s = [at(0, -123.001, 48.5), at(0, -122.999, 48.5), at(0, -123.001, 48.6), at(0, -124.05, 49.05), at(0, -124.06, 49.05)]
    const c = densestCenter(0, [], s)!
    expect(c[0]).toBeCloseTo(-123.0003, 3)
  })

  it('skips sightings of hidden groups and is null when the month has none', () => {
    const s = [at(4, -124, 49, 'K'), at(4, -124, 49, 'K'), at(4, -123, 48, 'J')]
    expect(densestCenter(4, ['J'], s)).toEqual([-123, 48])
    expect(densestCenter(5, ['J'], s)).toBeNull()
  })
})

describe('closeToCenter', () => {
  const view = { w: 1000, h: 800 }

  it('keeps the view when the new centre is within KEEP_SHARE of the smaller side', () => {
    expect(KEEP_SHARE).toBe(0.2)
    expect(closeToCenter([500, 400], [560, 440], view)).toBe(true) // 72 px
    expect(closeToCenter([500, 400], [500, 559], view)).toBe(true) // 159 px < 160
  })

  it('moves when the new centre is further away', () => {
    expect(closeToCenter([500, 400], [500, 561], view)).toBe(false)
    expect(closeToCenter([500, 400], [900, 400], view)).toBe(false)
  })
})
