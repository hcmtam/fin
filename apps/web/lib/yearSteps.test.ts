import { describe, expect, it } from 'vitest'
import { SEASON_MID, stepIndex, stepLabel, stepsOf } from './yearSteps'
import { seasonOf } from './year'

describe('year-by-year steps', () => {
  it("lists each picked year's seasons, Spring to Winter", () => {
    const steps = stepsOf([2019, 2022])
    expect(steps.map(stepLabel)).toEqual([
      '2019 · Spring', '2019 · Summer', '2019 · Fall', '2019 · Winter',
      '2022 · Spring', '2022 · Summer', '2022 · Fall', '2022 · Winter',
    ])
  })

  it('finds a step by year and season', () => {
    const steps = stepsOf([2019, 2022])
    expect(stepIndex(steps, 2022, 2)).toBe(5)
    expect(stepIndex(steps, 2020, 2)).toBe(-1)
  })

  it("places each season's year position inside that season", () => {
    for (const s of [0, 1, 2, 3] as const) expect(seasonOf(SEASON_MID[s])).toBe(s)
  })
})
