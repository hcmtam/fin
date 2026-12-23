'use client'
import Link from 'next/link'
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import type { SourceData } from '@/lib/geo'
import { mapThemeServerSnapshot, mapThemeSnapshot, subscribeMapTheme } from '@/lib/mapTheme'
import type { Style } from '@/lib/presentation'
import { cardAt, FIRST_T, progressOf, SEASON_CARDS } from '@/lib/seasonsScroll'
import type { SourceInfo } from '@/lib/sources'
import { tracksOf } from '@/lib/sources'
import type { Story } from '@/lib/story'
import { createYearStore } from '@/lib/yearStore'
import { CalvesSection } from './CalvesSection'
import { FinMap } from './FinMap'
import { LogoIcon } from './icons'
import { SeasonCard } from './SeasonCard'
import { SeasonsChart } from './SeasonsChart'
import { REDUCED, useMedia } from './useMedia'
import { useScrollYear } from './useScrollYear'

// dots only: the orcas swim on the chart, never on the map, where they would read as tracked positions
const DOTS: Style[] = ['dots']

/**
 * The year by scrolling: the map, story cards and chart stay in place while the page scrolls through
 * the months. With reduced motion it is a plain page: the cards in a column, then the whole chart.
 */
export function SeasonsStory({ story, info, data }: { story: Story; info: SourceInfo; data: SourceData }) {
  const reduced = useMedia(REDUCED)
  const [store] = useState(() => createYearStore(FIRST_T)) // its own year: the main page keeps its place
  const track = useRef<HTMLDivElement>(null)
  useScrollYear(track, store, !reduced)
  const theme = useSyncExternalStore(subscribeMapTheme, mapThemeSnapshot, mapThemeServerSnapshot)

  const [shown, setShown] = useState(0)
  const [started, setStarted] = useState(false)
  useEffect(
    () =>
      store.subscribe((t) => {
        setShown(cardAt(t))
        setStarted(t > FIRST_T + 0.2)
      }),
    [store],
  )

  const tracks = useMemo(() => tracksOf(info), [info])
  const counts = useMemo(() => {
    const c = Array<number>(12).fill(0)
    for (const f of data.sightings.features) c[f.properties.m]!++
    return c
  }, [data])
  const whaleDays = useMemo(() => story.series.srkwDays?.values ?? Array<number>(12).fill(0), [story])
  const cards = SEASON_CARDS.map((m) => story.cards.find((c) => c.period.month === m)!)

  /** A link in a card that isn't up got the focus: scroll to that card's month. */
  const goTo = (month: number) => {
    const el = track.current
    if (!el) return
    const top = el.getBoundingClientRect().top + window.scrollY
    window.scrollTo({ top: top + progressOf(month + 0.5) * (el.offsetHeight - window.innerHeight) })
  }

  const chart = <SeasonsChart counts={counts} whaleDays={whaleDays} store={store} still={reduced} />
  const header = (
    <header className="s-top">
      <Link href="/" className="brand" aria-label="Fin, the main page">
        <LogoIcon />
        <span className="name">Fin</span>
      </Link>
      <h1 className="sr-only">A year of orcas, season by season</h1>
    </header>
  )
  return (
    <div className={`seasons${reduced ? ' plain' : ''}`}>
      <main>
        {reduced ? (
          <>
            {header}
            <div className="s-cards">
              {cards.map((c) => (
                <SeasonCard key={c.id} card={c} on />
              ))}
            </div>
            {chart}
          </>
        ) : (
          <div ref={track} className="s-track">
            <div className="s-stage">
              {header}
              <div className="s-map">
                <FinMap tracks={tracks} nodes={data.nodes} sightings={data.sightings} theme={theme} styles={DOTS} still store={store} />
                <div className="s-cards">
                  {cards.map((c, i) => (
                    <SeasonCard key={c.id} card={c} on={i === shown} onFocus={i === shown ? undefined : () => goTo(c.period.month)} />
                  ))}
                </div>
                <p className="s-hint" data-on={!started}>
                  Scroll to move through the year
                </p>
              </div>
              {chart}
            </div>
          </div>
        )}
        <CalvesSection />
      </main>
    </div>
  )
}
