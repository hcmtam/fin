'use client'
import { useEffect, useRef } from 'react'
import { SEASONS } from '@/lib/year'
import { stepLabel, type Step } from '@/lib/yearSteps'

const FALLBACK_TICK = () => (typeof window !== 'undefined' && window.innerWidth <= 720 ? 96 : 140)

export type YearRulerProps = {
  steps: Step[]
  /** the step under the needle */
  index: number
  onStep: (i: number) => void
}

/**
 * The year-by-year ruler: every picked year's seasons in a row, the year over its Spring. Drag,
 * scroll, click a tick or use the arrow keys; it settles on one season of one year.
 */
export function YearRuler({ steps, index, onStep }: YearRulerProps) {
  const rulerRef = useRef<HTMLDivElement>(null)
  const tapeRef = useRef<HTMLDivElement>(null)
  const drag = useRef<{ x: number; start: number; moved: boolean } | null>(null)
  const wheel = useRef(0)
  const live = useRef({ index, onStep, n: steps.length })
  useEffect(() => {
    live.current = { index, onStep, n: steps.length }
  })

  const tickWidth = () => {
    const w = tapeRef.current?.firstElementChild?.getBoundingClientRect().width ?? 0
    return w > 0 ? w : FALLBACK_TICK()
  }
  const clamp = (i: number) => Math.max(0, Math.min(live.current.n - 1, i))
  const place = (offset: number, anim: boolean) => {
    const tape = tapeRef.current
    if (!tape) return
    tape.classList.toggle('anim', anim)
    tape.style.transform = `translateX(${offset}px)`
  }

  // the needle's step sits under the centre line
  useEffect(() => {
    place(-(index + 0.5) * tickWidth(), true)
  }, [index, steps.length])

  // scrolling steps the ruler: down or right is later
  useEffect(() => {
    const el = rulerRef.current!
    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey) return
      e.preventDefault()
      const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY
      wheel.current += e.deltaMode === 1 ? d * 40 : d
      const steps = Math.trunc(wheel.current / tickWidth())
      if (!steps) return
      wheel.current -= steps * tickWidth()
      const next = clamp(live.current.index + steps)
      if (next !== live.current.index) live.current.onStep(next)
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [])

  const onPointerDown = (e: React.PointerEvent) => {
    drag.current = { x: e.clientX, start: index, moved: false }
  }
  const onPointerMove = (e: React.PointerEvent) => {
    const d = drag.current
    if (!d) return
    const dx = e.clientX - d.x
    if (!d.moved && Math.abs(dx) > 3) {
      d.moved = true
      rulerRef.current?.setPointerCapture?.(e.pointerId)
      rulerRef.current?.classList.add('drag')
    }
    if (!d.moved) return
    place(-(d.start + 0.5) * tickWidth() + dx, false)
    const next = clamp(Math.round(d.start - dx / tickWidth()))
    if (next !== live.current.index) onStep(next)
  }
  const endDrag = () => {
    const d = drag.current
    rulerRef.current?.classList.remove('drag')
    if (d?.moved) place(-(live.current.index + 0.5) * tickWidth(), true)
    // keep `moved` for the click that follows pointerup, then clear
    setTimeout(() => (drag.current = null), 0)
  }
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault()
      const next = clamp(index + (e.key === 'ArrowRight' ? 1 : -1))
      if (next !== index) onStep(next)
    }
  }

  const cur = steps[index]
  return (
    <div
      ref={rulerRef}
      className="ruler years"
      role="slider"
      tabIndex={0}
      aria-label="Season and year"
      aria-orientation="horizontal"
      aria-valuemin={0}
      aria-valuemax={steps.length - 1}
      aria-valuenow={index}
      aria-valuetext={cur ? stepLabel(cur) : undefined}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      onKeyDown={onKeyDown}
    >
      <div className="rbg" />
      <div className="tape" ref={tapeRef}>
        {steps.map((s, i) => {
          const first = i === 0 || steps[i - 1]!.year !== s.year
          return (
            <div
              key={`${s.year}-${s.season}`}
              className={`tick season${first ? ' year' : ''}${i === index ? ' cur' : ''}`}
              style={{ '--c': SEASONS[s.season].color } as React.CSSProperties}
              onClick={() => {
                if (!drag.current?.moved) onStep(i)
              }}
            >
              <span className="sw" />
              <span className="lb">{SEASONS[s.season].name}</span>
              <span className="yr">{first ? s.year : ''}</span>
            </div>
          )
        })}
      </div>
      <div className="needle" />
    </div>
  )
}

export type RulerModeProps = {
  mode: 'seasons' | 'years'
  onMode: (m: 'seasons' | 'years') => void
  /** offer Seasons / Year by year (only when the source has years to step through) */
  years?: boolean
  /** the month graph above the ruler: shown or not */
  graph?: boolean
  onGraph?: (on: boolean) => void
}

/**
 * Above the ruler, on the right: the plain seasons ruler, or year by year through the picked
 * years; and See graph, an on/off toggle for the month graph above the ruler.
 */
export function RulerMode({ mode, onMode, years = true, graph = false, onGraph }: RulerModeProps) {
  return (
    <div className="ruler-mode" role="group" aria-label="Ruler">
      {years && (
        <>
          <button type="button" aria-pressed={mode === 'seasons'} onClick={() => onMode('seasons')}>
            Seasons
          </button>
          <button type="button" aria-pressed={mode === 'years'} onClick={() => onMode('years')}>
            Year by year
          </button>
        </>
      )}
      {onGraph && (
        <>
          {years && <span className="sep" aria-hidden="true" />}
          <button type="button" className="graph-btn" aria-pressed={graph} onClick={() => onGraph(!graph)}>
            See graph
          </button>
        </>
      )}
    </div>
  )
}
