import { describe, expect, it } from 'vitest'
import { clampT, loopDelta, wrapT, drawnSegments, headAt, seasonMonths, seasonOf, seasonStart, tapeOffset, weekToT, type PathNode } from './year'

const n = (week: number, lon: number, lat: number): PathNode => ({ pod: 'J', week, n: 1, lon, lat })

describe('year math', () => {
  it('seasonOf', () => {
    expect([11, 0, 2, 5, 8].map(seasonOf)).toEqual([0, 0, 1, 2, 3])
  })
  it('weekToT', () => {
    expect(weekToT(1)).toBeCloseTo(0.115, 3)
  })
  it('headAt', () => {
    expect(headAt([], 3)).toBeNull()
    const nodes = [n(1, 0, 0), n(5, 10, 20)]
    expect(headAt(nodes, -1)).toEqual([0, 0])
    expect(headAt(nodes, 12)).toEqual([10, 20])
    expect(headAt(nodes, (weekToT(1) + weekToT(5)) / 2)).toEqual([5, 10])
  })
  it('drawnSegments splits inferred gaps', () => {
    const nodes = [n(1, 0, 0), n(2, 1, 1), n(5, 2, 2), n(6, 3, 3)]
    const segs = drawnSegments(nodes, 12)
    expect(segs.map((s) => s.inferred)).toEqual([false, true, false])
  })
  it('clampT and tapeOffset', () => {
    expect(clampT(-3)).toBe(0)
    expect(clampT(20)).toBe(11.999)
    expect(tapeOffset(2, 10)).toBe(-20)
  })
  it('wrapT loops the year and loopDelta goes the short way round', () => {
    expect(wrapT(12.5)).toBeCloseTo(0.5)
    expect(wrapT(-0.5)).toBeCloseTo(11.5)
    expect(wrapT(12)).toBe(0)
    expect(loopDelta(11.5, 0.5)).toBeCloseTo(1)
    expect(loopDelta(0.5, 11.5)).toBeCloseTo(-1)
    expect(loopDelta(2.5, 5.5)).toBeCloseTo(3)
  })
})

describe('routed paths', () => {
  const pt = (week: number, lon: number, inferred?: boolean): PathNode => ({ pod: 'G', week, n: 0, lon, lat: 0, inferred })
  // weeks 1 -> 3 (a gap) routed through two bends at fractional weeks
  const route = [pt(1, 0), pt(1.5, 1, true), pt(2.5, 2, true), pt(3, 3, true), pt(4, 4, false)]

  it('the flag on a node decides inferred, not the fractional week gap', () => {
    const segs = drawnSegments(route, weekToT(4))
    expect(segs.map((s) => s.inferred)).toEqual([true, false])
    expect(segs[0].coords.map((c) => c[0])).toEqual([0, 1, 2, 3])
  })

  it('the head moves along the bends by fractional week', () => {
    expect(headAt(route, weekToT(2))?.[0]).toBeCloseTo(1.5)
  })
})

describe("the ruler's season", () => {
  it('lists its months, Winter across the year end', () => {
    expect(seasonMonths(6.5)).toEqual([5, 6, 7])
    expect(seasonMonths(0.2)).toEqual([0, 1, 11])
    expect(seasonMonths(11.5)).toEqual([0, 1, 11])
  })

  it('starts Spring in Mar, Summer in Jun, Fall in Sep, Winter in Dec', () => {
    expect([2.5, 5.5, 8.5, 11.5, 0.5].map(seasonStart)).toEqual([2, 5, 8, 11, 11])
  })

  // a node in Jan, Mar, Jun, Jul and Dec; lon is the node's index
  const ns: PathNode[] = [1, 10, 23, 30, 50].map((week, i) => ({ pod: 'J', week, n: 1, lon: i, lat: 0 }))

  it("draws only the season's stretch, joined to the point before it", () => {
    const segs = drawnSegments(ns, 7, 5)
    expect(segs.flatMap((s) => s.coords).map(([x]) => x).slice(0, 3)).toEqual([1, 2, 3])
    // the head is on its way from Jul to Dec
    const head = segs.at(-1)!.coords.at(-1)!
    expect(head[0]).toBeGreaterThan(3)
    expect(head[0]).toBeLessThan(4)
  })

  it('wraps Winter round the year end: Dec, then Jan', () => {
    const xs = drawnSegments(ns, 0.5, 11).flatMap((s) => s.coords).map(([x]) => x)
    expect(xs.slice(0, 4)).toEqual([3, 4, 4, 0])
    expect(xs).not.toContain(2)
  })

  it('without a start, still draws from the beginning of the year', () => {
    expect(drawnSegments(ns, 7).flatMap((s) => s.coords)[0]).toEqual([0, 0])
  })
})
