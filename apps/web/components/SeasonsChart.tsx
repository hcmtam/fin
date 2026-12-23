'use client'
import { useEffect, useMemo, useRef, useState } from 'react'
import { chartLayout, needleX } from '@/lib/monthChart'
import { lineYAt, podAt } from '@/lib/seasonsScroll'
import { SEASONS, seasonOf } from '@/lib/year'
import type { YearStore } from '@/lib/yearStore'
import { SwimmingOrca } from './SwimmingOrca'
import { useMedia } from './useMedia'

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
// the drawing in SVG units, and the orcas' size on it: a phone gets a narrower, taller one so its text stays readable
const WIDE = { W: 1000, H: 96, top: 62, foot: 24, orcas: 0.8, letters: 3 }
const NARROW = { W: 360, H: 84, top: 44, foot: 20, orcas: 0.5, letters: 1 }

export type SeasonsChartProps = {
  /** sightings per month, Jan first */
  counts: number[]
  /** Southern Resident whale days per month, Jan first */
  whaleDays: number[]
  store: YearStore
  /** reduced motion: the orcas hold still */
  still: boolean
}

/**
 * The year as a chart: a bar of sightings a month and the whale-days line, drawn as far as the year
 * has gone, with an orca and her calves swimming along it. They turn round when the year runs back.
 */
export function SeasonsChart({ counts, whaleDays, store, still }: SeasonsChartProps) {
  const narrow = useMedia('(max-width: 720px)')
  const { W, H, top, foot, orcas, letters } = narrow ? NARROW : WIDE
  const chart = useMemo(() => chartLayout(counts, whaleDays, W, H), [counts, whaleDays, W, H])
  const drawn = useRef<SVGRectElement>(null)
  const pod = useRef<SVGGElement>(null)
  const calf = useRef<SVGGElement>(null)
  const [month, setMonth] = useState(() => Math.floor(store.get()))

  useEffect(() => {
    let last = store.get()
    let way = 1
    const half = 49 * orcas // half an adult's length
    const apply = (t: number) => {
      if (Math.abs(t - last) > 0.01) {
        way = t > last ? 1 : -1
        last = t
      }
      const x = needleX(chart, t)
      const inside = Math.min(W - half, Math.max(half, x))
      const { growth } = podAt(t)
      drawn.current?.setAttribute('width', x.toFixed(1))
      pod.current?.setAttribute('transform', `translate(${inside.toFixed(1)} ${(lineYAt(chart, t) - 24 * orcas).toFixed(1)}) scale(${way * orcas} ${orcas})`)
      calf.current?.setAttribute('transform', `translate(${(-27 - 62 * growth).toFixed(1)} ${(15 + 2 * growth).toFixed(1)}) scale(${(0.73 + 0.29 * growth).toFixed(3)})`)
      setMonth(Math.floor(t)) // bails out when unchanged
    }
    apply(last)
    return store.subscribe(apply)
  }, [store, chart, W, orcas])

  const { newborn, hats } = podAt(month)
  return (
    <section className="s-chart" aria-label="Sightings and whale days by month">
      <svg viewBox={`0 ${-top} ${W} ${H + top + foot}`} aria-hidden="true">
        <clipPath id="s-drawn">
          <rect ref={drawn} x={0} y={-top} width={0} height={H + 2 * top} />
        </clipPath>
        {chart.bars.map((b) => (
          <g key={b.month} className={b.month === month ? 'on' : undefined} style={{ ['--c' as string]: SEASONS[seasonOf(b.month)]!.color }}>
            <rect className="bar" x={b.x} y={H - b.h} width={b.w} height={b.h} rx={3} />
            <text x={b.x + b.w / 2} y={H + 17}>
              {MONTHS[b.month]!.slice(0, letters)}
            </text>
          </g>
        ))}
        <path className="days" d={chart.line} clipPath="url(#s-drawn)" />
        <g ref={pod}>
          <g ref={calf}>
            <SwimmingOrca calf hat={hats} still={still} />
          </g>
          <g transform="translate(-14 17) scale(.6)" className={`newborn${newborn ? ' on' : ''}`}>
            <SwimmingOrca calf hat={hats} still={still} />
          </g>
          <g transform="translate(-48 -33) scale(1.7)">
            <SwimmingOrca hat={hats} still={still} />
          </g>
        </g>
      </svg>
      <table className="sr-only">
        <caption>GBIF sightings and Southern Resident whale days by month</caption>
        <thead>
          <tr>
            <th scope="col">Month</th>
            <th scope="col">GBIF sightings</th>
            <th scope="col">Whale days</th>
          </tr>
        </thead>
        <tbody>
          {MONTHS.map((m, i) => (
            <tr key={m}>
              <th scope="row">{m}</th>
              <td>{counts[i]}</td>
              <td>{whaleDays[i]}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="s-key" data-testid="month-values">
        <strong className="month">{MONTHS[month]}</strong>
        <div>
          <i className="bar" style={{ background: SEASONS[seasonOf(month)]!.color }} />
          <span>
            GBIF sightings
            <small>All orcas, total for 2019 to November 2026</small>
          </span>
          <b>{counts[month]}</b>
        </div>
        <div>
          <i className="line" />
          <span>
            Whale days
            <small>Southern Residents, monthly average 2018–2022 (Shields 2023)</small>
          </span>
          <b>{whaleDays[month]}</b>
        </div>
      </div>
    </section>
  )
}
