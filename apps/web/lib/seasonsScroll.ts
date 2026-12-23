import type { ChartLayout } from './monthChart'
import { seasonOf } from './year'

/**
 * The seasons page's timing: how far the page is scrolled (0 to 1) sets the year position, and the
 * year position sets the story card and the orcas on the chart.
 */

/** The page opens in mid-January and ends in mid-December, each on its month's label. */
export const FIRST_T = 0.5
export const LAST_T = 11.5

const between01 = (v: number) => Math.min(1, Math.max(0, v))

export const tAt = (progress: number): number => FIRST_T + between01(progress) * (LAST_T - FIRST_T)
export const progressOf = (t: number): number => between01((t - FIRST_T) / (LAST_T - FIRST_T))

/** The months whose story cards the page shows, one a season: winter, spring, summer, fall. */
export const SEASON_CARDS = [0, 3, 6, 9]

/** Which of SEASON_CARDS is up at t; December is back to winter's. */
export const cardAt = (t: number): number => seasonOf(t)

export type Pod = {
  /** the calf's growth: 0 until April, 1 from October */
  growth: number
  newborn: boolean
  hats: boolean
}

/**
 * The orcas at t. The calf is there all year; the newborn comes in October, as resident births peak
 * between fall and spring (Government of Canada 2018, which names no months).
 */
export const podAt = (t: number): Pod => ({ growth: between01((t - 3) / 6), newborn: t >= 9, hats: t >= 11 })

/** The height of the whale-days line at t, straight between months as it is drawn. */
export function lineYAt({ dots }: ChartLayout, t: number): number {
  const u = Math.min(11, Math.max(0, t - 0.5))
  const i = Math.min(10, Math.floor(u))
  return dots[i]!.y + (dots[i + 1]!.y - dots[i]!.y) * (u - i)
}
