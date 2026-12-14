'use client'
import { useEffect, useRef, useState } from 'react'
import { parseYears, toggleYear, yearSpan, yearsLabel } from '@/lib/yearFilter'

const PAUSE = 600 // ms after the last keystroke before the bars follow the text

export type YearPickerProps = {
  open: boolean
  /** the shown source's data years, as [first, last] */
  range: [number, number]
  /** sightings per year */
  counts: Record<number, number>
  /** the years shown on the map; never empty */
  picked: number[]
  onChange: (years: number[]) => void
  onClose: () => void
  /** bar and slider colour: the shown source's */
  color?: string
}

/**
 * "Filter by year": slides down from the top. A bar per year with its count on top (click to
 * add or remove that year), a slider for a span, and the selected years as text to type into.
 */
export function YearPicker({ open, range, counts, picked, onChange, onClose, color = '#4fd1c5' }: YearPickerProps) {
  const [first, last] = range
  const years = yearSpan(first, last)
  const sheetRef = useRef<HTMLElement>(null)
  const fieldRef = useRef<HTMLInputElement>(null)
  const returnTo = useRef<HTMLElement | null>(null)
  const typing = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const [text, setText] = useState(() => yearsLabel(picked))
  const [error, setError] = useState('')
  const [errText, setErrText] = useState('') // kept while the message fades out
  const [tipOpen, setTipOpen] = useState(false)
  const live = useRef({ onClose })
  useEffect(() => {
    live.current = { onClose }
  })

  // the field follows the bars and slider at once, unless the visitor is typing in it
  const label = yearsLabel(picked)
  useEffect(() => {
    if (document.activeElement !== fieldRef.current) {
      setText(label)
      setError('')
    }
  }, [label])

  useEffect(() => () => clearTimeout(typing.current), [])

  // open: remember focus, focus the first bar; Esc closes (the tip first, if pinned)
  useEffect(() => {
    if (!open) return
    returnTo.current = document.activeElement as HTMLElement | null
    const t = setTimeout(() => sheetRef.current?.querySelector<HTMLElement>('.bar')?.focus(), 60)
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      live.current.onClose()
    }
    const onClick = () => setTipOpen(false)
    window.addEventListener('keydown', onKey)
    document.addEventListener('click', onClick)
    return () => {
      clearTimeout(t)
      window.removeEventListener('keydown', onKey)
      document.removeEventListener('click', onClick)
      setTipOpen(false)
      returnTo.current?.focus()
    }
  }, [open])

  const showError = (msg: string) => {
    setError(msg)
    if (msg) setErrText(msg)
  }
  const fromField = (value: string) => {
    clearTimeout(typing.current)
    const r = parseYears(value, first, last)
    if ('error' in r) return showError(r.error)
    showError('')
    onChange(r.years)
  }

  const lo = Math.min(...picked)
  const hi = Math.max(...picked)
  const pct = (v: number) => (last === first ? 0 : (v - first) / (last - first))
  const span = (a: number, b: number) => onChange(years.filter((y) => y >= a && y <= b))
  const maxN = Math.max(1, ...years.map((y) => counts[y] ?? 0))

  return (
    <>
      <div className={`year-backdrop${open ? ' open' : ''}`} onClick={onClose} />
      <section
        ref={sheetRef}
        className={`year-sheet${open ? ' open' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="year-h"
        aria-hidden={!open}
        inert={!open}
        style={{ '--c': color } as React.CSSProperties}
      >
        <header>
          <h2 id="year-h">Filter by year</h2>
          <button type="button" className="x" aria-label="Close" onClick={onClose}>
            ×
          </button>
        </header>
        <div className="body">
          <div className="hist" role="group" aria-label="Years">
            {years.map((y) => {
              const n = counts[y] ?? 0
              return (
                <button
                  key={y}
                  type="button"
                  className="bar"
                  aria-pressed={picked.includes(y)}
                  aria-label={`${y}, ${n} sightings`}
                  onClick={() => onChange(toggleYear(picked, y))}
                >
                  <span className="n">{n}</span>
                  <span className="b" style={{ height: Math.round((n / maxN) * 72) }} />
                </button>
              )
            })}
          </div>
          <div className="dual">
            <div className="track" />
            <div
              className="fill"
              style={{ left: `calc(9px + (100% - 18px) * ${pct(lo)})`, width: `calc((100% - 18px) * ${pct(hi) - pct(lo)})` }}
            />
            <input type="range" aria-label="From year" min={first} max={last} step={1} value={lo}
              onChange={(e) => span(Math.min(Number(e.target.value), hi), hi)} />
            <input type="range" aria-label="To year" min={first} max={last} step={1} value={hi}
              onChange={(e) => span(lo, Math.max(Number(e.target.value), lo))} />
          </div>
          <div className="axis">
            {years.map((y) => (
              <span key={y}>{y}</span>
            ))}
          </div>
          <div className="years-field">
            <div className="head">
              <label htmlFor="years-input">Selected years</label>
              <button
                type="button"
                className="tip"
                aria-label="Accepted format"
                aria-expanded={tipOpen}
                aria-controls="years-tip"
                onClick={(e) => {
                  e.stopPropagation()
                  setTipOpen((o) => !o)
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Escape' && tipOpen) {
                    e.stopPropagation()
                    e.nativeEvent.stopImmediatePropagation()
                    setTipOpen(false)
                  }
                }}
              >
                i
              </button>
              <div className="tipbox" id="years-tip" role="tooltip">
                Enter years separated by commas. Use a dash for a span. Example: 2019, 2021–2023
              </div>
            </div>
            <input
              ref={fieldRef}
              id="years-input"
              type="text"
              inputMode="numeric"
              autoComplete="off"
              spellCheck={false}
              aria-describedby="years-tip years-err"
              aria-invalid={!!error}
              value={text}
              onChange={(e) => {
                const v = e.target.value
                setText(v)
                clearTimeout(typing.current)
                typing.current = setTimeout(() => fromField(v), PAUSE)
              }}
              onKeyDown={(e) => e.key === 'Enter' && fromField(text)}
              // leaving with valid text tidies it ("2021,2022" -> "2021–2022"); invalid text stays to fix
              onBlur={() => {
                const r = parseYears(text, first, last)
                fromField(text)
                if (!('error' in r)) setText(yearsLabel(r.years))
              }}
            />
            <div className={`err${error ? ' show' : ''}`} id="years-err" role="alert">
              {errText}
            </div>
          </div>
        </div>
      </section>
    </>
  )
}
