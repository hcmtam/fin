import { scaleBand, scaleLinear } from 'd3-scale'
import { line } from 'd3-shape'
import { MAX_T } from './year'

/**
 * Layout for the month graph (See graph, above the ruler): a bar of sightings a month and the
 * whale-days line, in SVG units, plus the needle's place for a year position and back.
 */

const round = (v: number) => Math.round(v * 10) / 10

export type Bar = { month: number; x: number; w: number; h: number }
/** The seasonal timeline: a bar of sightings a month, and the whale-days line on its own scale. */
export type ChartLayout = { bars: Bar[]; line: string; dots: { x: number; y: number }[] }

export function chartLayout(counts: number[], whaleDays: number[], width: number, height: number): ChartLayout {
  const x = scaleBand<number>().domain(counts.map((_, i) => i)).range([0, width]).paddingInner(0.25)
  const yBars = scaleLinear().domain([0, Math.max(1, ...counts)]).range([0, height])
  const yLine = scaleLinear().domain([0, Math.max(1, ...whaleDays)]).range([height, 0])
  const mid = (i: number) => (x(i) ?? 0) + x.bandwidth() / 2
  const dots = whaleDays.map((v, i) => ({ x: round(mid(i)), y: round(yLine(v)) }))
  return {
    bars: counts.map((c, i) => ({ month: i, x: round(x(i) ?? 0), w: round(x.bandwidth()), h: round(yBars(c)) })),
    line: line<{ x: number; y: number }>().x((d) => d.x).y((d) => d.y)(dots) ?? '',
    dots,
  }
}

/**
 * Where the needle stands for a year position t (0-12, mid-month at m + 0.5, as the ruler puts
 * it): on the middle of a month's bar mid-month, gliding evenly between, and never past the first
 * or last bar.
 */
export function needleX({ bars }: ChartLayout, t: number): number {
  const mid = (m: number) => bars[m]!.x + bars[m]!.w / 2
  const step = (mid(11) - mid(0)) / 11
  const x = mid(0) + (t - 0.5) * step
  return Math.min(bars[11]!.x + bars[11]!.w, Math.max(bars[0]!.x, x))
}

/** The year position under x on the graph: needleX turned round, held within the year. */
export function tAtX({ bars }: ChartLayout, x: number): number {
  const mid = (m: number) => bars[m]!.x + bars[m]!.w / 2
  const step = (mid(11) - mid(0)) / 11
  return Math.min(MAX_T, Math.max(0, 0.5 + (x - mid(0)) / step))
}
