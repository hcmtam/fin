'use client'
import { useEffect, useRef, useState } from 'react'
import { SEASONS, countLabel, seasonOf, tapeOffset, wrapT, type MonthCount } from '@/lib/year'
import { yearStore as defaultStore, type YearStore } from '@/lib/yearStore'

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const monthOf = (t: number) => Math.floor(wrapT(t)) % 12
const readoutOf = (m: number) => `${MONTHS[m]} · ${SEASONS[seasonOf(m)].name}`
const FALLBACK_TICK = () => (typeof window !== 'undefined' && window.innerWidth <= 720 ? 96 : 140)

export type RulerProps = {
  counts: MonthCount[]
  onSeek: (t: number, opts?: { instant?: boolean }) => void
  store?: YearStore
}

export function Ruler({ counts, onSeek, store = defaultStore }: RulerProps) {
  const rulerRef = useRef<HTMLDivElement>(null)
  const tapeRef = useRef<HTMLDivElement>(null)
  const drag = useRef<{ x: number; t: number; moved: boolean } | null>(null)
  const [month, setMonth] = useState(() => monthOf(store.get()))

  const tickWidth = () => {
    const w = tapeRef.current?.firstElementChild?.getBoundingClientRect().width ?? 0
    return w > 0 ? w : FALLBACK_TICK()
  }

  useEffect(() => {
    const apply = (t: number) => {
      // the tape is drawn three times; the needle sits in the middle copy, so Jan follows Dec
      if (tapeRef.current) tapeRef.current.style.transform = `translateX(${tapeOffset(t + 12, tickWidth())}px)`
      setMonth(monthOf(t)) // bails out when unchanged
    }
    apply(store.get())
    return store.subscribe(apply)
  }, [store])

  const onPointerDown = (e: React.PointerEvent) => {
    drag.current = { x: e.clientX, t: store.get(), moved: false }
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
    if (d.moved) onSeek(wrapT(d.t - dx / tickWidth()), { instant: true })
  }
  const endDrag = () => {
    rulerRef.current?.classList.remove('drag')
    // keep `moved` for the click that follows pointerup, then clear
    setTimeout(() => (drag.current = null), 0)
  }
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowLeft') {
      e.preventDefault()
      onSeek(wrapT(month - 1 + 0.5), { instant: true })
    } else if (e.key === 'ArrowRight') {
      e.preventDefault()
      onSeek(wrapT(month + 1 + 0.5), { instant: true })
    }
  }

  return (
    <div
      ref={rulerRef}
      className="ruler"
      role="slider"
      tabIndex={0}
      aria-label="Month of the year"
      aria-orientation="horizontal"
      aria-valuemin={0}
      aria-valuemax={11}
      aria-valuenow={month}
      aria-valuetext={readoutOf(month)}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      onKeyDown={onKeyDown}
    >
      <div className="rbg" />
      <div className="tape" ref={tapeRef}>
        {[0, 1, 2].map((copy) =>
          MONTHS.map((name, m) => {
            const s = seasonOf(m)
            const first = s !== seasonOf(m - 1 + 12)
            const c = counts[m]
            return (
              <div
                key={`${copy}-${name}`}
                className={`tick${first ? ' season' : ''}${m === month ? ' cur' : ''}`}
                aria-hidden={copy === 1 ? undefined : true}
                style={{ '--c': SEASONS[s].color } as React.CSSProperties}
                onClick={() => {
                  if (!drag.current?.moved) onSeek(m + 0.5)
                }}
              >
                <span className="sw" />
                <span className="lb">{name}</span>
                <span className="ct">{countLabel(c)}</span>
                <span className="ss">{SEASONS[s].name}</span>
              </div>
            )
          }),
        )}
      </div>
      <div className="needle" />
    </div>
  )
}
