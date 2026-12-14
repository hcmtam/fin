import { describe, expect, test } from 'vitest'
import { chartLayout, needleX, tAtX } from './monthChart'

describe('chartLayout', () => {
  const counts = [10, 20, 40, 0, 0, 0, 0, 0, 0, 0, 0, 5]
  const days = [5, 10, 20, 0, 0, 0, 0, 0, 0, 0, 0, 15]
  const c = chartLayout(counts, days, 600, 120)

  test('one bar a month, tallest for the busiest month', () => {
    expect(c.bars).toHaveLength(12)
    const tallest = c.bars.reduce((a, b) => (b.h > a.h ? b : a))
    expect(tallest.month).toBe(2)
    expect(tallest.h).toBeCloseTo(120)
    expect(c.bars[3]!.h).toBe(0)
  })

  test('bars sit left to right, Jan first, without overlapping', () => {
    for (let i = 1; i < 12; i++) expect(c.bars[i]!.x).toBeGreaterThan(c.bars[i - 1]!.x + c.bars[i - 1]!.w)
  })

  test('the whale-days line runs through every month on its own scale', () => {
    expect(c.line.startsWith('M')).toBe(true)
    expect(c.line.split(/[ML]/).filter(Boolean)).toHaveLength(12)
    expect(c.dots[2]!.y).toBeCloseTo(0)
  })
})

describe('needleX', () => {
  const c = chartLayout(Array(12).fill(1), Array(12).fill(1), 600, 120)
  const mid = (m: number) => c.bars[m]!.x + c.bars[m]!.w / 2
  // bar positions are rounded to 0.1, so these hold to within half an SVG unit

  test('mid-month sits on the middle of its bar', () => {
    expect(needleX(c, 0.5)).toBeCloseTo(mid(0), 0)
    expect(needleX(c, 6.5)).toBeCloseTo(mid(6), 0)
    expect(needleX(c, 11.5)).toBeCloseTo(mid(11), 0)
  })
  test('moves evenly between months', () => {
    expect(needleX(c, 7)).toBeCloseTo((mid(6) + mid(7)) / 2, 0)
  })
  test('stays within the bars at the ends of the year', () => {
    expect(needleX(c, 0)).toBeCloseTo(c.bars[0]!.x, 0)
    expect(needleX(c, 11.999)).toBeCloseTo(c.bars[11]!.x + c.bars[11]!.w, 0)
  })
})

describe('tAtX', () => {
  const c = chartLayout(Array(12).fill(1), Array(12).fill(1), 600, 120)
  test('undoes needleX across the year', () => {
    for (const t of [0.5, 3.25, 6.5, 11.5]) expect(tAtX(c, needleX(c, t))).toBeCloseTo(t, 2)
  })
  test('left of the first bar is the start of the year, right of the last is its end', () => {
    expect(tAtX(c, -50)).toBe(0)
    expect(tAtX(c, 900)).toBeCloseTo(11.999)
  })
})
