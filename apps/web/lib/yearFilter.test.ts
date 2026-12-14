import { describe, expect, it } from 'vitest'
import { countByYear, latestYears, parseYears, toggleYear, yearSpan, yearsLabel } from './yearFilter'

describe('years filter', () => {
  it('spans every year from first to last', () => {
    expect(yearSpan(2019, 2022)).toEqual([2019, 2020, 2021, 2022])
  })

  it('labels runs of years', () => {
    expect(yearsLabel([2019, 2020, 2021])).toBe('2019–2021')
    expect(yearsLabel([2023, 2019])).toBe('2019, 2023')
    expect(yearsLabel([2019, 2020, 2023])).toBe('2019–2020, 2023')
    expect(yearsLabel([2024])).toBe('2024')
  })

  it('toggles a year, keeping the last one', () => {
    expect(toggleYear([2019, 2021], 2020)).toEqual([2019, 2020, 2021])
    expect(toggleYear([2019, 2021], 2019)).toEqual([2021])
    expect(toggleYear([2021], 2021)).toEqual([2021])
  })

  it('reads typed years and spans', () => {
    expect(parseYears('2019, 2021-2023', 2019, 2026)).toEqual({ years: [2019, 2021, 2022, 2023] })
    expect(parseYears(' 2024 – 2025 ', 2019, 2026)).toEqual({ years: [2024, 2025] })
  })

  it('explains what is wrong with the text', () => {
    expect(parseYears('  ', 2019, 2026)).toEqual({ error: 'Enter at least one year.' })
    expect(parseYears('2019,', 2019, 2026)).toEqual({ error: 'Remove the extra comma.' })
    expect(parseYears('2019–20', 2019, 2026)).toEqual({ error: 'Invalid format. Use years or year spans, e.g. 2019, 2021–2023.' })
    expect(parseYears('2023-2021', 2019, 2026)).toEqual({ error: '2023–2021 runs backwards. Put the earlier year first.' })
    expect(parseYears('2018', 2019, 2026)).toEqual({ error: 'The data covers 2019–2026. 2018 is outside it.' })
  })

  it('counts sightings per year, zero for empty years', () => {
    expect(countByYear([2019, 2019, 2021, 2030], 2019, 2021)).toEqual({ 2019: 2, 2020: 0, 2021: 1 })
  })
})

describe('latestYears', () => {
  it('keeps the latest 5 years of a long record', () => {
    expect(latestYears(1990, 2026)).toEqual([2022, 2023, 2024, 2025, 2026])
  })

  it('keeps all of a shorter one', () => {
    expect(latestYears(2023, 2025)).toEqual([2023, 2024, 2025])
  })
})
