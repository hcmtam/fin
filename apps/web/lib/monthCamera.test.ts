import { describe, expect, it } from 'vitest'
import { seasonBounds } from './camera'
import type { SourceData } from './geo'
import { monthAt, monthCenter, monthFrame, type MonthData } from './monthCamera'

const dot = (m: number, pod: string | null, at: [number, number]) => ({
  type: 'Feature' as const,
  geometry: { type: 'Point' as const, coordinates: at },
  properties: { m, y: 2024, s: 0 as const, pod },
})
const sightings = (...f: ReturnType<typeof dot>[]): SourceData['sightings'] => ({ type: 'FeatureCollection', features: f })
const data = (over: Partial<MonthData> = {}): MonthData => ({ tracks: [{ id: 'G' }], nodes: {}, sightings: sightings(), hidden: [], ...over })

describe('monthAt', () => {
  it('floors t and keeps it within the year', () => {
    expect(monthAt(0)).toBe(0)
    expect(monthAt(3.7)).toBe(3)
    expect(monthAt(12)).toBe(11)
    expect(monthAt(-1)).toBe(0)
  })
})

describe('monthFrame', () => {
  it('falls back to the season box for a month with no data', () => {
    expect(monthFrame(data(), 6.5)).toEqual(seasonBounds[2])
  })

  it('ignores sightings of hidden tracks', () => {
    const d = data({ sightings: sightings(dot(1, 'G', [-123, 48.5])), hidden: ['G'] })
    expect(monthFrame(d, 1.5)).toEqual(seasonBounds[0])
  })
})

describe('monthCenter', () => {
  it('centres on the densest cluster of the month', () => {
    const d = data({
      sightings: sightings(dot(2, 'G', [-123.01, 48.51]), dot(2, 'G', [-123.02, 48.52]), dot(2, 'G', [-124.9, 49.9]), dot(5, 'G', [-125, 50])),
    })
    const [lng, lat] = monthCenter(d, 2.5)
    expect(lng).toBeCloseTo(-123.015)
    expect(lat).toBeCloseTo(48.515)
  })

  it('uses the middle of the season box when the month has nothing', () => {
    const [[w, s], [e, n]] = seasonBounds[0]
    expect(monthCenter(data(), 0.5)).toEqual([(w + e) / 2, (s + n) / 2])
  })
})
