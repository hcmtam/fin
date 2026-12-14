import { describe, expect, it } from 'vitest'
import { MONTH_ZOOM, boundsOf, cameraFor, centerOf, monthBounds, podBounds, seasonBounds } from './camera'
import type { PathNode } from './year'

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
  it('centres on the middle of the box at zoom 8', () => {
    expect(MONTH_ZOOM).toBe(8)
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
