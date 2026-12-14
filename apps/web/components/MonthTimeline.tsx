'use client'
import { useEffect, useMemo, useRef, useState } from 'react'
import { SEASONS, seasonOf, wrapT } from '@/lib/year'
import { chartLayout, needleX, tAtX } from '@/lib/monthChart'
import type { YearStore } from '@/lib/yearStore'
import { labelOf, rulerMonthPx, useWheelSeek, type Seek } from './useWheelSeek'

const SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
// the drawing area, in SVG units
const W = 640
const H = 96
const TOP = 14
const BOTTOM = 22

export type MonthTimelineProps = {
  /** sightings per month, Jan first */
  counts: number[]
  /** Southern Resident whale days per month, Jan first */
  whaleDays: number[]
  /** the year position the needle and the lit bar follow */
  store: YearStore
  /** what the bars count, for the key and the label */
  countsName: string
  /**
   * given, the graph moves the year: scrolling over it (as on the ruler), dragging across it (the
   * needle follows the pointer, which is how a phone scrolls it) and clicking a month
   */
  onSeek?: Seek
}

/**
 * The seasonal timeline: a bar of sightings a month, the Southern Resident whale days as a dashed
 * line on its own scale, and a needle on the year position. Shown above the ruler by See graph,
 * where it follows the year and moves it. The needle moves without re-rendering; only a change of
 * month does.
 */
export function MonthTimeline({ counts, whaleDays, store, countsName, onSeek }: MonthTimelineProps) {
  const chart = useMemo(() => chartLayout(counts, whaleDays, W, H), [counts, whaleDays])
  const svg = useRef<SVGSVGElement>(null)
  const needle = useRef<SVGGElement>(null)
  const [month, setMonth] = useState(() => Math.floor(wrapT(store.get())) % 12)

  useEffect(() => {
    const apply = (t: number) => {
      needle.current?.setAttribute('transform', `translate(${needleX(chart, t).toFixed(1)} 0)`)
      setMonth(Math.floor(wrapT(t)) % 12) // bails out when unchanged
    }
    apply(store.get())
    return store.subscribe(apply)
  }, [store, chart])

  // a scroll moves the year as fast as it does on the ruler (the graph's months are much narrower)
  useWheelSeek(svg, store, onSeek, rulerMonthPx)

  // a drag scrubs: the needle follows the pointer, then settles on the month it is let go in
  const drag = useRef<{ x0: number; moved: boolean; t: number } | null>(null)
  const tAt = (clientX: number) => {
    const r = svg.current!.getBoundingClientRect()
    return tAtX(chart, ((clientX - r.left) / (r.width || W)) * W)
  }
  const onPointerDown = (e: React.PointerEvent) => {
    if (onSeek) drag.current = { x0: e.clientX, moved: false, t: store.get() }
  }
  const onPointerMove = (e: React.PointerEvent) => {
    const d = drag.current
    if (!d || !onSeek) return
    if (!d.moved && Math.abs(e.clientX - d.x0) > 3) {
      d.moved = true
      svg.current?.setPointerCapture?.(e.pointerId)
    }
    if (!d.moved) return
    d.t = tAt(e.clientX)
    onSeek(d.t, { instant: true })
  }
  const endDrag = () => {
    const d = drag.current
    if (d?.moved) onSeek?.(labelOf(d.t))
    // keep `moved` for the click that follows pointerup, then clear
    setTimeout(() => (drag.current = null), 0)
  }

  const step = chart.bars[1]!.x - chart.bars[0]!.x
  return (
    <div className="mtl">
      <svg
        ref={svg}
        className={onSeek ? 'live' : undefined}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        viewBox={`0 ${-TOP} ${W} ${H + TOP + BOTTOM}`}
        role="img"
        aria-label={`${countsName} per month as bars, Southern Resident whale days as a line`}
      >
        {chart.bars.map((b) => (
          <rect
            key={b.month}
            className={`mtl-bar${b.month === month ? ' on' : ''}`}
            x={b.x}
            y={H - b.h}
            width={b.w}
            height={b.h}
            rx={2}
            style={{ ['--c' as string]: SEASONS[seasonOf(b.month)]!.color }}
          />
        ))}
        <path className="mtl-days" d={chart.line} />
        {chart.dots.map((d, i) => (
          <circle key={i} className="mtl-daydot" cx={d.x} cy={d.y} r={i === month ? 4 : 2.5} />
        ))}
        {SHORT.map((s, i) => (
          <text key={s} x={chart.dots[i]!.x} y={H + 16} className={i === month ? 'on' : undefined}>
            {s}
          </text>
        ))}
        <g ref={needle} className="mtl-needle">
          <line y1={-TOP} y2={H + 4} />
        </g>
        {/* a full-height strip a month to click; the ruler is the keyboard way to move */}
        {onSeek &&
          chart.bars.map((b) => (
            <rect
              key={`hit-${b.month}`}
              className="mtl-hit"
              x={b.x - (step - b.w) / 2}
              y={-TOP}
              width={step}
              height={H + TOP + BOTTOM}
              onClick={() => {
                if (!drag.current?.moved) onSeek(b.month + 0.5)
              }}
            >
              <title>{`${SHORT[b.month]}: ${counts[b.month]} · ${whaleDays[b.month]} whale days`}</title>
            </rect>
          ))}
      </svg>
      <div className="mtl-key">
        <span>
          <i className="bar" /> {countsName}
        </span>
        <span>
          <i className="line" /> Whale days (Shields 2023)
        </span>
      </div>
    </div>
  )
}
