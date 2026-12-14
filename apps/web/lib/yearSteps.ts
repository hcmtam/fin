import { SEASONS, type Season } from './year'

/**
 * The year-by-year ruler: each picked year's four seasons in turn, Spring to Winter, then the
 * next picked year. A step shows one season of one year.
 */

/** The seasons in a year's order on the ruler: Spring, Summer, Fall, Winter. */
export const STEP_SEASONS: Season[] = [1, 2, 3, 0]
/** A month in each season, where the year position goes for that step (Winter: mid-January). */
export const SEASON_MID: Record<Season, number> = { 0: 0.5, 1: 3.5, 2: 6.5, 3: 9.5 }

export type Step = { year: number; season: Season }

export const stepsOf = (years: number[]): Step[] => years.flatMap((year) => STEP_SEASONS.map((season) => ({ year, season })))

/** The step for a year and season, or -1 when that year is not on the ruler. */
export const stepIndex = (steps: Step[], year: number, season: Season): number =>
  steps.findIndex((s) => s.year === year && s.season === season)

export const stepLabel = (s: Step): string => `${s.year} · ${SEASONS[s.season].name}`
