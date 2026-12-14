'use client'
import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import type { Credit, Series, StoryCard } from '@/lib/story'

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
/** Credits that fit at the bottom of a card; any more are listed in About the data. */
export const MAX_CREDITS = 2

const paragraphs = (body: string) =>
  body
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p, i) => <p key={i}>{p}</p>)

const link = (href: string, text: string) => (
  <a href={href} target="_blank" rel="noopener noreferrer">
    {text}
  </a>
)

/** "Hanson et al. (2021), PLOS ONE", or the page title when the authors are the publisher. */
export const citeOf = (s: Credit) =>
  s.authors === s.publisher ? `${s.publisher} (${s.year}), “${s.title}”` : `${s.authors} (${s.year}), ${s.publisher}`

/** Twelve bars, the card's month lit in its season colour. */
function MonthChart({ series, month }: { series: Series; month: number }) {
  const W = 320
  const H = 96
  const bw = W / 12
  const max = Math.max(...series.values, 1)
  return (
    <>
    <svg viewBox={`0 0 ${W} ${H + 16}`} aria-hidden="true">
      {series.values.map((v, i) => {
        const h = Math.max(1, (v / max) * H)
        const on = i === month
        return (
          <g key={i}>
            <rect x={i * bw + 3} y={H - h} width={bw - 6} height={h} rx={2} fill={on ? 'var(--c)' : '#ffffff30'}>
              <title>{`${MONTHS[i]}: ${v}`}</title>
            </rect>
            <text x={i * bw + bw / 2} y={H + 12} textAnchor="middle" fontSize={8.5} fill="#fff" opacity={on ? 1 : 0.5}>
              {MONTHS[i]![0]}
            </text>
            {on && (
              <text x={i * bw + bw / 2} y={H - h - 3} textAnchor="middle" fontSize={8} fill="#fff">
                {v}
              </text>
            )}
          </g>
        )
      })}
    </svg>
    {/* the same numbers for screen readers: the bars carry no text a reader can step through */}
    <table className="sr-only">
      <caption>{series.name} by month</caption>
      <tbody>
        {series.values.map((v, i) => (
          <tr key={i} aria-current={i === month ? 'true' : undefined}>
            <th scope="row">{MONTHS[i]}</th>
            <td>{v}</td>
          </tr>
        ))}
      </tbody>
    </table>
    </>
  )
}

function ChartPanel({ series, month }: { series: Record<string, Series>; month: number }) {
  const ids = Object.keys(series)
  const [shown, setShown] = useState(ids[0])
  const s = shown ? series[shown] : undefined
  if (!s) return null
  return (
    <div className="chart">
      <MonthChart series={s} month={month} />
      {ids.length > 1 && (
        <div className="series" role="group" aria-label="Chart data">
          {ids.map((id) => (
            <button key={id} type="button" aria-pressed={id === shown} onClick={() => setShown(id)}>
              {series[id]!.name}
            </button>
          ))}
        </div>
      )}
      <div className="cap">{s.caption}</div>
    </div>
  )
}

export type StoryCardBodyProps = {
  card: StoryCard
  series: Record<string, Series>
  /** e.g. "Summer · Jun" */
  kick: string
  /** footer naming the shown source's data ('' for none) */
  badge: string
  /** opens About the data, where credits that don't fit on the card are listed */
  onMoreCredits: () => void
}

/** One month's story card: photo, tabs (the first about the orcas) and its credits at the bottom. */
export function StoryCardBody({ card, series, kick, badge, onMoreCredits }: StoryCardBodyProps) {
  const uid = useId()
  const [tab, setTab] = useState(0)
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([])
  const n = card.tabs.length
  const select = (i: number) => {
    setTab(i)
    tabRefs.current[i]?.focus()
  }
  const onKey = (e: KeyboardEvent, i: number) => {
    if (e.key === 'ArrowRight') select((i + 1) % n)
    else if (e.key === 'ArrowLeft') select((i - 1 + n) % n)
  }

  // the primary source, then the photo, then other sources; the overflow goes to About the data
  const primary = card.credits.find((c) => c.role === 'primary')!
  const credits: ReactNode[] = [
    <>
      <span className="lbl">{card.sourceLabel}: </span>
      {link(primary.url, citeOf(primary))}
    </>,
    ...(card.image
      ? [
          <>
            Photo: {link(card.image.page, card.image.credit)}, {card.image.license}
          </>,
        ]
      : []),
    ...card.credits
      .filter((c) => c.role !== 'primary')
      .map((c) => (
        <>
          Also: {link(c.url, citeOf(c))}
        </>
      )),
  ]
  const rest = credits.length - MAX_CREDITS

  return (
    <>
      <div className="kick">
        <i />
        {kick}
      </div>
      <h2>{card.title}</h2>
      <p className="sub">{card.subtitle}</p>
      <div className="tabs" role="tablist" aria-label={card.title}>
        {card.tabs.map((t, i) => (
          <button
            key={t.id}
            ref={(el) => {
              tabRefs.current[i] = el
            }}
            type="button"
            role="tab"
            id={`${uid}-t${i}`}
            aria-controls={`${uid}-p${i}`}
            aria-selected={i === tab}
            tabIndex={i === tab ? 0 : -1}
            onClick={() => select(i)}
            onKeyDown={(e) => onKey(e, i)}
          >
            {t.label}
          </button>
        ))}
      </div>
      {card.tabs.map((t, i) => (
        <div key={t.id} className="panel" role="tabpanel" id={`${uid}-p${i}`} aria-labelledby={`${uid}-t${i}`} hidden={i !== tab}>
          {/* the photo heads the first tab, so the tabs stay in view on short screens */}
          {i === 0 && card.image && (
            <figure className="photo">
              {/* eslint-disable-next-line @next/next/no-img-element -- remote free-licence photo, credited below */}
              <img src={card.image.src} alt={card.image.alt} loading="lazy" draggable={false} />
            </figure>
          )}
          {paragraphs(t.body)}
          {t.chart && <ChartPanel series={series} month={card.period.month} />}
        </div>
      ))}
      <div className="credit">
        {credits.slice(0, MAX_CREDITS).map((c, i) => (
          <div key={i}>{c}</div>
        ))}
        {rest > 0 && (
          <div>
            <button type="button" className="more" onClick={onMoreCredits}>
              {`+${rest} more credit${rest > 1 ? 's' : ''} in About the data`}
            </button>
          </div>
        )}
        {badge && <div className="src">{badge}</div>}
      </div>
    </>
  )
}
