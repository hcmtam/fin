'use client'
import { gsap } from 'gsap'
import dynamic from 'next/dynamic'
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { prefersReducedMotion } from '@/lib/camera'
import type { StoryGeo } from '@/lib/geo'
import { creditsOf, type Story } from '@/lib/story'
import { citeOf } from './StoryCardBody'
import { mapThemeServerSnapshot, mapThemeSnapshot, setMapTheme, subscribeMapTheme } from '@/lib/mapTheme'
import { stylesFor, type Style } from '@/lib/presentation'
import { podColorsServerSnapshot, podColorsSnapshot, resetPodColors, savePodColor, subscribePodColors } from '@/lib/podColors'
import { resetStyleColors, saveStyleColors, styleColorsServerSnapshot, styleColorsSnapshot, subscribeStyleColors } from '@/lib/styleColors'
import { tracksOf } from '@/lib/sources'
import { loopDelta, seasonOf, wrapT, type Track } from '@/lib/year'
import { SEASON_MID, stepIndex, stepsOf, type Step } from '@/lib/yearSteps'
import { countByYear, latestYears, yearSpan } from '@/lib/yearFilter'
import { yearStore } from '@/lib/yearStore'
import type { View } from '@/lib/densityGrid'
import type { SourceData } from '@/lib/geo'
import { LoadingOrca } from './LoadingOrca'
import { FinMap, type MapView } from './FinMap'
import { PodLegend } from './PodLegend'
import { PresentationPicker } from './PresentationPicker'
import { Ruler } from './Ruler'
import { RulerMode, YearRuler } from './YearRuler'
import { SightingCard, type PickedSighting } from './SightingCard'
import { StoryDeck } from './StoryDeck'
import { SubscriptionPicker } from './SubscriptionPicker'
import { ThemePicker } from './ThemePicker'
import { Toolbar } from './Toolbar'
import { StyleEditor } from './StyleEditor'
import { YearPicker } from './YearPicker'
import { obisNote } from '@/lib/obis'
import { useObis } from './useObis'

// the month graph and its d3 modules load only when See graph is first turned on
const MonthTimeline = dynamic(() => import('./MonthTimeline').then((m) => m.MonthTimeline), { ssr: false })

const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

export type FinStoryProps = { geo: StoryGeo; story: Story }

export function FinStory({ geo, story }: FinStoryProps) {
  const [home, setHome] = useState(0)
  const [themesOpen, setThemesOpen] = useState(false)
  const [yearsOpen, setYearsOpen] = useState(false)
  const [editing, setEditing] = useState(false)
  // heat map and dot colours from Edit Styles (server render uses the defaults, so hydration matches)
  const styleColors = useSyncExternalStore(subscribeStyleColors, styleColorsSnapshot, styleColorsServerSnapshot)
  const theme = useSyncExternalStore(subscribeMapTheme, mapThemeSnapshot, mapThemeServerSnapshot)
  const viewRef = useRef<(() => MapView) | null>(null)
  const [playing, setPlaying] = useState(false)
  const [infoOpen, setInfoOpen] = useState(false)
  // every source and photo the story cards credit, for About the data
  const credits = useMemo(() => creditsOf(story.cards), [story.cards])
  // the subscription on the map; the picker hands it over once it has settled
  // only the sources this build offers (geo.list); it opens on GBIF (real sightings) when offered
  const offered = geo.list
  const [firstSource] = useState(() => Math.max(0, offered.findIndex((s) => s.id === 'gbif')))
  const [shown, setShown] = useState(firstSource)
  const [waiting, setWaiting] = useState(false)
  const [hidden, setHidden] = useState<string[]>([])
  // how each source is drawn (path, heat map, dots), kept per source while the page is open
  const [styleChoice, setStyleChoice] = useState<Record<string, Style[]>>({})
  // saved colours (server render uses the defaults, so hydration matches)
  const podColors = useSyncExternalStore(subscribePodColors, podColorsSnapshot, podColorsServerSnapshot)
  const info = offered[shown]!
  // a live source (OBIS): the browser asks its API for the records in the map's view as it moves
  const live = info.live === true
  const [view, setView] = useState<View | null>(null)
  const obis = useObis(live, view)
  const liveData = useMemo<SourceData>(
    () => ({
      connected: true,
      nodes: {},
      sightings: obis.result?.sightings ?? { type: 'FeatureCollection', features: [] },
      counts: [],
      years: obis.result?.years ?? null,
    }),
    [obis.result],
  )
  const data = live ? liveData : geo.sources[info.id]!
  const styles = stylesFor(styleChoice, info.id)
  // the years shown, kept per source while the page is open
  const [yearChoice, setYearChoice] = useState<Record<string, number[]>>({})
  // a choice outside the data's years (a live source's range moves with the view) falls back to all
  const inRange = data.years ? (yearChoice[info.id] ?? []).filter((y) => y >= data.years![0] && y <= data.years![1]) : []
  // to begin with: every year of the illustrative data, the latest 5 years of a real source
  const startYears = (first: number, last: number) => (info.id === 'mock' ? yearSpan(first, last) : latestYears(first, last))
  const picked = data.years ? (inRange.length ? inRange : startYears(...data.years)) : null
  const pickedKey = picked?.join(',') ?? ''
  // the ruler: the seasons of the year (all picked years together), or year by year through them
  const [rulerMode, setRulerMode] = useState<'seasons' | 'years'>('seasons')
  const [step, setStep] = useState(0)
  const steps = useMemo(() => stepsOf(picked ?? []), [pickedKey]) // eslint-disable-line react-hooks/exhaustive-deps
  const yearMode = rulerMode === 'years' && steps.length > 0
  const stepAt = Math.min(step, Math.max(0, steps.length - 1))
  // new steps (the picked years changed) keep the ruler on the same year and season when it is still there
  const lastStep = useRef<Step | null>(null)
  useEffect(() => {
    const s = lastStep.current
    const i = s ? stepIndex(steps, s.year, s.season) : -1
    if (i >= 0) setStep(i)
  }, [pickedKey]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    lastStep.current = steps[stepAt] ?? null
  })
  const activeYear = yearMode ? steps[stepAt]!.year : null
  const sightings = useMemo(
    () =>
      picked
        ? { ...data.sightings, features: data.sightings.features.filter((f) => (activeYear === null ? picked.includes(f.properties.y) : f.properties.y === activeYear)) }
        : data.sightings,
    [data, pickedKey, activeYear], // eslint-disable-line react-hooks/exhaustive-deps
  )
  // the month graph above the ruler: the sightings on the map, by month
  const [graph, setGraph] = useState(false)
  const monthCounts = useMemo(() => {
    const c = Array<number>(12).fill(0)
    for (const f of sightings.features) c[f.properties.m]!++
    return c
  }, [sightings])
  const whaleDays = useMemo(() => story.series.srkwDays?.values ?? Array<number>(12).fill(0), [story.series])
  const yearCounts = useMemo(
    () => (data.years ? countByYear(data.sightings.features.map((f) => f.properties.y), ...data.years) : {}),
    [data],
  )
  const colorOf = (id: string, fallback: string) => (podColors as Record<string, string>)[id] ?? fallback
  const groups = useMemo(() => info.groups.map((g) => ({ ...g, color: colorOf(g.id, g.color) })), [info, podColors]) // eslint-disable-line react-hooks/exhaustive-deps
  const tracks = useMemo(() => tracksOf(info).map((t) => ({ ...t, color: colorOf(t.id, t.color) })), [info, podColors]) // eslint-disable-line react-hooks/exhaustive-deps
  const pickerSources = useMemo(
    () => offered.map((s) => ({ id: s.id, name: s.name, color: s.color, connected: true })),
    [offered],
  )
  // the clicked sighting dot (its detail card); a new subscription lets go of it
  const [sighting, setSighting] = useState<PickedSighting | null>(null)
  const unpick = useCallback(() => setSighting(null), [])
  // a dot clicked: its card opens and the Edit Styles panel (from the presentation picker) closes
  const onPick = useCallback((p: PickedSighting | null) => {
    setSighting(p)
    if (p) setEditing(false)
  }, [])
  const onShow = useCallback((i: number) => {
    setShown(i)
    setHidden([])
    setSighting(null)
  }, [])
  // the legend's name or icon: bring that pod into view (showing it if it was hidden)
  const [focus, setFocus] = useState<{ id: string; n: number } | null>(null)
  const focusPod = (id: string) => {
    setHidden((h) => h.filter((x) => x !== id))
    setFocus((f) => ({ id, n: (f?.n ?? 0) + 1 }))
  }
  const togglePod = (id: string) => setHidden((h) => (h.includes(id) ? h.filter((x) => x !== id) : [...h, id]))
  const tween = useRef<gsap.core.Tween | null>(null)
  const infoClose = useRef<HTMLButtonElement>(null)

  const seekTween = useRef<gsap.core.Tween | null>(null)

  // year-by-year Play steps a season every two seconds
  const playTimer = useRef<ReturnType<typeof setInterval> | null>(null)
  const isPlaying = () => tween.current !== null || playTimer.current !== null

  const stopPlay = useCallback(() => {
    tween.current?.kill()
    tween.current = null
    if (playTimer.current) clearInterval(playTimer.current)
    playTimer.current = null
    setPlaying(false)
  }, [])

  /** Move the year to t the short way round the loop (Dec -> Jan goes forward one month). */
  const seek = useCallback((t: number, opts: { instant?: boolean } = {}) => {
    seekTween.current?.kill()
    seekTween.current = null
    const from = yearStore.get()
    const d = loopDelta(from, t)
    if (opts.instant || prefersReducedMotion() || Math.abs(d) < 1e-6) {
      yearStore.set(wrapT(t))
      return
    }
    const o = { v: from }
    seekTween.current = gsap.to(o, {
      v: from + d,
      duration: Math.min(1.2, 0.35 + 0.12 * Math.abs(d)),
      ease: 'power2.out',
      onUpdate: () => yearStore.set(wrapT(o.v)),
      onComplete: () => {
        seekTween.current = null
      },
    })
  }, [])

  /** Year by year: put the ruler on step i and the year position in that season. */
  const goStep = (i: number, opts?: { instant?: boolean }) => {
    const s = steps[i]
    if (!s) return
    setStep(i)
    seek(SEASON_MID[s.season], opts)
  }

  // Play runs the year round and round, two seconds a month, until stopped. Year by year, it runs
  // from the first picked year's Spring to the last one's Winter, then stops.
  const onPlay = () => {
    if (isPlaying()) return stopPlay()
    seekTween.current?.kill()
    if (yearMode) {
      let i = stepAt >= steps.length - 1 ? 0 : stepAt
      goStep(i)
      setPlaying(true)
      playTimer.current = setInterval(() => {
        i++
        if (i >= steps.length) return stopPlay()
        goStep(i)
      }, 2000)
      return
    }
    const start = yearStore.get()
    const o = { v: start }
    setPlaying(true)
    tween.current = gsap.to(o, {
      v: start + 12,
      duration: 24,
      ease: 'none',
      repeat: -1,
      onUpdate: () => yearStore.set(wrapT(o.v)),
    })
  }

  // any wheel or touch input hands control back to the reader
  useEffect(() => {
    const cancel = () => {
      if (tween.current || playTimer.current) stopPlay()
    }
    window.addEventListener('wheel', cancel, { passive: true })
    window.addEventListener('touchstart', cancel, { passive: true })
    return () => {
      window.removeEventListener('wheel', cancel)
      window.removeEventListener('touchstart', cancel)
      tween.current?.kill()
      tween.current = null
      if (playTimer.current) clearInterval(playTimer.current)
    }
  }, [stopPlay])

  // after a resize the ruler's tick width changes; re-emit t so the tape realigns
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined
    const onResize = () => {
      clearTimeout(timer)
      timer = setTimeout(() => {
        const t = yearStore.get()
        yearStore.set(t + 1e-6)
        yearStore.set(t)
      }, 150)
    }
    window.addEventListener('resize', onResize)
    return () => {
      clearTimeout(timer)
      window.removeEventListener('resize', onResize)
    }
  }, [])

  useEffect(() => {
    if (!infoOpen) return
    infoClose.current?.focus()
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setInfoOpen(false)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [infoOpen])

  const onSeek = (t: number, opts?: { instant?: boolean }) => {
    if (isPlaying()) stopPlay()
    // year by year, a story card's season moves the ruler within the year it is on
    if (yearMode) {
      const i = stepIndex(steps, steps[stepAt]!.year, seasonOf(t))
      if (i >= 0) setStep(i)
    }
    seek(t, opts)
  }

  const onStep = (i: number) => {
    if (isPlaying()) stopPlay()
    goStep(i, { instant: true })
  }

  // new picked years change the steps; a year-by-year Play stops rather than run on old ones
  useEffect(() => {
    if (playTimer.current) stopPlay()
  }, [pickedKey, stopPlay])

  const onRulerMode = (m: 'seasons' | 'years') => {
    if (m === rulerMode) return
    if (isPlaying()) stopPlay()
    setRulerMode(m)
    // year by year starts on the first picked year, in the season the ruler is on
    if (m === 'years' && steps.length) {
      const i = Math.max(0, stepIndex(steps, steps[0]!.year, seasonOf(yearStore.get())))
      goStep(i, { instant: true })
    }
  }

  const onBrand = () => {
    if (isPlaying()) stopPlay()
    setHome((h) => h + 1)
  }

  return (
    <>
      <FinMap
        tracks={tracks}
        nodes={data.nodes}
        sightings={sightings}
        hidden={hidden}
        theme={theme}
        styles={styles}
        focus={focus}
        viewRef={viewRef}
        onView={setView}
        live={live}
        colors={styleColors}
        picked={sighting}
        onPick={onPick}
      />
      <div className="shade-top" />
      <Toolbar
        onPlay={onPlay}
        onThemes={() => setThemesOpen(true)}
        onInfo={() => setInfoOpen(true)}
        onBrand={onBrand}
        themesOpen={themesOpen}
        playing={playing}
        years={picked}
        onYears={() => setYearsOpen(true)}
        yearsOpen={yearsOpen}
        color={info.color}
      />
      <div className="side">
        <div className="species" role="group" aria-labelledby="species-label">
          <div className="label" id="species-label">
            Species
          </div>
          <div className="name">Orcinus Orca</div>
        </div>
        <SubscriptionPicker sources={pickerSources} onShow={onShow} onWaiting={setWaiting} initial={firstSource} />
        <PodLegend groups={groups} hidden={hidden} onToggle={togglePod} onFocus={focusPod} waiting={waiting} />
        {live && (
          <div className="live-status" role="status">
            {obis.status === 'error'
              ? 'OBIS is not responding. Move the map to try again.'
              : obis.status === 'loading' || !obis.result
                ? 'Loading OBIS sightings in view…'
                : null}
          </div>
        )}
      </div>
      <main className={graph ? 'story with-graph' : 'story'}>
        <StoryDeck story={story} badge={info.badge} onSeek={onSeek} home={home} onMoreCredits={() => setInfoOpen(true)} />
      </main>
      <PresentationPicker
        styles={styles}
        onChange={(next) => setStyleChoice((c) => ({ ...c, [info.id]: next }))}
        heat={styleColors.heat}
        onEdit={() => setEditing((e) => !e)}
        editing={editing}
      />
      <StyleEditor
        open={editing}
        onClose={() => setEditing(false)}
        // the path colours are the shown source's own tracks, and only when it has path data
        tracks={tracks
          .filter((t) => (data.nodes[t.id]?.length ?? 0) > 1)
          .map((t) => ({ id: t.id, color: t.color, name: groups.find((g) => g.id === t.id)?.name ?? 'Path' }))}
        colors={styleColors}
        onColors={saveStyleColors}
        onTrackColor={(id, c) => savePodColor(id as Track, c)}
        onReset={() => {
          resetStyleColors()
          resetPodColors()
        }}
      />
      {graph && (
        <section className="graph-dock" aria-label="Month graph">
          <MonthTimeline
            counts={monthCounts}
            whaleDays={whaleDays}
            store={yearStore}
            countsName={`${info.name} sightings`}
            onSeek={onSeek}
          />
        </section>
      )}
      {yearMode ? <YearRuler steps={steps} index={stepAt} onStep={onStep} /> : <Ruler onSeek={onSeek} />}
      <RulerMode mode={rulerMode} onMode={onRulerMode} years={steps.length > 0} graph={graph} onGraph={setGraph} />
      <SightingCard picked={sighting} subscription={info.name} onClose={unpick} />
      {/* the only subscription fetched live is OBIS; the others ship with the page */}
      <LoadingOrca on={live && obis.status === 'loading'} />
      {data.years && picked && (
        <YearPicker
          key={info.id}
          open={yearsOpen}
          range={data.years}
          counts={yearCounts}
          picked={picked}
          onChange={(years) => setYearChoice((c) => ({ ...c, [info.id]: years }))}
          onClose={() => setYearsOpen(false)}
          color={info.color}
        />
      )}
      <ThemePicker
        open={themesOpen}
        theme={theme}
        onPick={setMapTheme}
        onClose={() => setThemesOpen(false)}
        getView={() => viewRef.current?.() ?? null}
      />
      {infoOpen && (
        <div className="info-backdrop" onClick={() => setInfoOpen(false)}>
          <div
            className="card info"
            role="dialog"
            aria-modal="true"
            aria-labelledby="fin-info-h"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 id="fin-info-h">About the data</h2>
            <p>{story.dataNote}</p>
            {story.mockNote && <p>{story.mockNote}</p>}
            <p className="src">{story.attribution}</p>
            {obisNote(obis.taken) && <p className="src">{obisNote(obis.taken)}</p>}
            <h3>Story sources</h3>
            <ul>
              {credits.sources.map((s) => (
                <li key={s.url}>
                  <a href={s.url} target="_blank" rel="noopener noreferrer">
                    {citeOf(s)}
                  </a>
                </li>
              ))}
            </ul>
            <h3>Photos</h3>
            <ul>
              {credits.photos.map(({ month, image }) => (
                <li key={month}>
                  {`${MONTH_NAMES[month]}: `}
                  <a href={image.page} target="_blank" rel="noopener noreferrer">
                    {image.credit}
                  </a>
                  {`, ${image.license}, via Wikimedia Commons`}
                </li>
              ))}
            </ul>
            <button ref={infoClose} type="button" className="close" onClick={() => setInfoOpen(false)}>
              Close
            </button>
          </div>
        </div>
      )}
    </>
  )
}
