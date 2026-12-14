import { describe, expect, it } from 'vitest'
import { dotsFilter, drawnCollection, fullCollection } from './mapData'
import type { PathNode } from './year'

const node = (pod: string, week: number, lon: number, lat: number): PathNode => ({ pod, week, n: 1, lon, lat })
// weeks 1,2 contiguous; 2 -> 5 is a gap (inferred)
const nodes: Record<string, PathNode[]> = {
  J: [node('J', 1, 0, 0), node('J', 2, 1, 0), node('J', 5, 2, 0)],
  K: [],
  L: [node('L', 1, 5, 5)],
}

describe('fullCollection', () => {
  it('one LineString per pod with at least two nodes, tagged with pod', () => {
    const fc = fullCollection(nodes, ['J', 'K', 'L'])
    expect(fc.features).toHaveLength(1)
    expect(fc.features[0].properties).toEqual({ pod: 'J' })
    expect(fc.features[0].geometry.coordinates).toEqual([[0, 0], [1, 0], [2, 0]])
  })
})

describe('drawnCollection', () => {
  it('splits segments into solid and inferred features tagged by pod', () => {
    const fc = drawnCollection(nodes, ['J', 'K', 'L'], 12)
    expect(fc.features.map((f) => f.properties)).toEqual([
      { pod: 'J', inferred: false },
      { pod: 'J', inferred: true },
    ])
    expect(fc.features[1].geometry.coordinates).toEqual([[1, 0], [2, 0]])
  })

  it('is empty before any path starts', () => {
    expect(drawnCollection(nodes, ['J', 'K', 'L'], 0).features).toEqual([])
  })
})

describe('dotsFilter', () => {
  it("shows only the ruler's season, for the given groups", () => {
    expect(dotsFilter(6.7, ['J', 'K', 'L'])).toEqual([
      'all',
      ['in', ['get', 'm'], ['literal', [5, 6, 7]]],
      ['any', ['==', ['typeof', ['get', 'pod']], 'null'], ['in', ['get', 'pod'], ['literal', ['J', 'K', 'L']]]],
    ])
    // Winter spans the year end: Dec, Jan and Feb together
    expect(dotsFilter(0.5, [])[1]).toEqual(['in', ['get', 'm'], ['literal', [0, 1, 11]]])
    expect(dotsFilter(11.999, [])[1]).toEqual(['in', ['get', 'm'], ['literal', [0, 1, 11]]])
  })

  it('always keeps sightings that name no pod', () => {
    expect(dotsFilter(2, [])[2]).toEqual(['any', ['==', ['typeof', ['get', 'pod']], 'null'], ['in', ['get', 'pod'], ['literal', []]]])
  })

  it('keeps only the visible pods', () => {
    expect(dotsFilter(2, ['K'])[2]).toEqual(['any', ['==', ['typeof', ['get', 'pod']], 'null'], ['in', ['get', 'pod'], ['literal', ['K']]]])
  })
})

describe('a source with one track', () => {
  const g: PathNode[] = [
    { pod: 'G', week: 1, n: 3, lon: 0, lat: 0 },
    { pod: 'G', week: 2, n: 4, lon: 1, lat: 0 },
  ]
  it('draws only the ids asked for', () => {
    const all = { ...nodes, G: g }
    expect(fullCollection(all, ['G']).features.map((f) => f.properties.pod)).toEqual(['G'])
    expect(drawnCollection(all, ['G'], 12).features.every((f) => f.properties.pod === 'G')).toBe(true)
    expect(fullCollection(all, ['J', 'K', 'L']).features.map((f) => f.properties.pod)).not.toContain('G')
  })
})
