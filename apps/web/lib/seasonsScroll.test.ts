import { describe, expect, it } from 'vitest'
import { chartLayout } from './monthChart'
import { cardAt, lineYAt, podAt, progressOf, SEASON_CARDS, tAt } from './seasonsScroll'

describe('tAt', () => {
  it('runs from mid-January to mid-December, and holds at the ends', () => {
    expect(tAt(0)).toBe(0.5)
    expect(tAt(0.5)).toBe(6)
    expect(tAt(1)).toBe(11.5)
    expect(tAt(-1)).toBe(0.5)
    expect(tAt(2)).toBe(11.5)
  })

  it('progressOf turns it round', () => {
    expect(tAt(progressOf(3.5))).toBeCloseTo(3.5)
  })
})

describe('cardAt', () => {
  it('shows each season its card, back to winter in December', () => {
    const month = (m: number) => SEASON_CARDS[cardAt(m + 0.5)]
    expect([0, 1].map(month)).toEqual([0, 0])
    expect([2, 3, 4].map(month)).toEqual([3, 3, 3])
    expect([5, 6, 7].map(month)).toEqual([6, 6, 6])
    expect([8, 9, 10].map(month)).toEqual([9, 9, 9])
    expect(month(11)).toBe(0)
  })
})

describe('podAt', () => {
  it('keeps the calf all year, growing from April to September', () => {
    expect(podAt(0.5).growth).toBe(0)
    expect(podAt(2.9).growth).toBe(0)
    expect(podAt(6).growth).toBeCloseTo(0.5)
    expect(podAt(9).growth).toBe(1)
    expect(podAt(11.5).growth).toBe(1)
  })

  it('adds a newborn from October and hats in December', () => {
    expect(podAt(8.99)).toMatchObject({ newborn: false, hats: false })
    expect(podAt(9)).toMatchObject({ newborn: true, hats: false })
    expect(podAt(11)).toMatchObject({ newborn: true, hats: true })
  })
})

describe('lineYAt', () => {
  const chart = chartLayout(Array(12).fill(1), [0, 10, 0, 0, 0, 0, 0, 0, 0, 0, 0, 5], 640, 100)

  it('follows the whale-days line between months and holds at its ends', () => {
    expect(lineYAt(chart, 0.5)).toBe(100)
    expect(lineYAt(chart, 1.5)).toBe(0)
    expect(lineYAt(chart, 1)).toBe(50)
    expect(lineYAt(chart, 0)).toBe(100)
    expect(lineYAt(chart, 11.9)).toBe(50)
  })
})
