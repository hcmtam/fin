'use client'
import dynamic from 'next/dynamic'
import { useCallback, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import type { StoryGeo } from '@/lib/geo'
import { mapThemeServerSnapshot, mapThemeSnapshot, setMapTheme, subscribeMapTheme } from '@/lib/mapTheme'
import { podColorsServerSnapshot, podColorsSnapshot, resetPodColors, savePodColor, subscribePodColors } from '@/lib/podColors'
import { stylesFor, type Style } from '@/lib/presentation'
import { tracksOf } from '@/lib/sources'
import type { Story } from '@/lib/story'
import { resetStyleColors, saveStyleColors, styleColorsServerSnapshot, styleColorsSnapshot, subscribeStyleColors } from '@/lib/styleColors'
import { seasonOf, type Track } from '@/lib/year'
import { stepIndex } from '@/lib/yearSteps'
import { yearStore } from '@/lib/yearStore'
import { FinMap, type MapView } from './FinMap'
import { InfoDialog } from './InfoDialog'
import { LoadingOrca } from './LoadingOrca'
import { PodLegend } from './PodLegend'
import { PresentationPicker } from './PresentationPicker'
import { Ruler } from './Ruler'
import { SightingCard, type PickedSighting } from './SightingCard'
import { StoryDeck } from './StoryDeck'
import { StyleEditor } from './StyleEditor'
import { SubscriptionPicker } from './SubscriptionPicker'
import { ThemePicker } from './ThemePicker'
import { Toolbar } from './Toolbar'
import { usePlayback, useRulerRealign } from './usePlayback'
import { useStorySource } from './useStorySource'
import { useYearSteps } from './useYearSteps'
import { YearPicker } from './YearPicker'
import { RulerMode, YearRuler } from './YearRuler'

// the month graph and its d3 modules load only when See graph is first turned on
const MonthTimeline = dynamic(() => import('./MonthTimeline').then((m) => m.MonthTimeline), { ssr: false })

export type FinStoryProps = { geo: StoryGeo; story: Story }

/** The page: the map, the story deck, the ruler and the panels around them. */
export function FinStory({ geo, story }: FinStoryProps) {
  const [home, setHome] = useState(0)
  const [themesOpen, setThemesOpen] = useState(false)
  const [yearsOpen, setYearsOpen] = useState(false)
  const [editing, setEditing] = useState(false)
  const [infoOpen, setInfoOpen] = useState(false)
  const closeInfo = useCallback(() => setInfoOpen(false), [])
  const [graph, setGraph] = useState(false)
  // saved colours and theme (server render uses the defaults, so hydration matches)
  const styleColors = useSyncExternalStore(subscribeStyleColors, styleColorsSnapshot, styleColorsServerSnapshot)
  const podColors = useSyncExternalStore(subscribePodColors, podColorsSnapshot, podColorsServerSnapshot)
  const theme = useSyncExternalStore(subscribeMapTheme, mapThemeSnapshot, mapThemeServerSnapshot)
  const viewRef = useRef<(() => MapView) | null>(null)

  const source = useStorySource(geo)
  const { info, live, data, obis } = source
  const years = useYearSteps(info.id, data)
  const { picked, steps, stepAt, yearMode, sightings } = years
  const play = usePlayback(years)
  useRulerRealign()

  // how each source is drawn (path, heat map, dots), kept per source while the page is open
  const [styleChoice, setStyleChoice] = useState<Record<string, Style[]>>({})
  const styles = stylesFor(styleChoice, info.id)
  const [hidden, setHidden] = useState<string[]>([])
  const colorOf = (id: string, fallback: string) => (podColors as Record<string, string>)[id] ?? fallback
  const groups = useMemo(() => info.groups.map((g) => ({ ...g, color: colorOf(g.id, g.color) })), [info, podColors]) // eslint-disable-line react-hooks/exhaustive-deps
  const tracks = useMemo(() => tracksOf(info).map((t) => ({ ...t, color: colorOf(t.id, t.color) })), [info, podColors]) // eslint-disable-line react-hooks/exhaustive-deps

  // the month graph above the ruler: the sightings on the map, by month
  const monthCounts = useMemo(() => {
    const c = Array<number>(12).fill(0)
    for (const f of sightings.features) c[f.properties.m]!++
    return c
  }, [sightings])
  const whaleDays = useMemo(() => story.series.srkwDays?.values ?? Array<number>(12).fill(0), [story.series])

  // the clicked sighting dot (its detail card); a new subscription lets go of it
  const [sighting, setSighting] = useState<PickedSighting | null>(null)
  const unpick = useCallback(() => setSighting(null), [])
  // a dot clicked: its card opens and the Edit Styles panel (from the presentation picker) closes
  const onPick = useCallback((p: PickedSighting | null) => {
    setSighting(p)
    if (p) setEditing(false)
  }, [])
  const { show } = source
  const onShow = useCallback(
    (i: number) => {
      show(i)
      setHidden([])
      setSighting(null)
    },
    [show],
  )
  const [waiting, setWaiting] = useState(false)

  // the legend's name or icon: bring that pod into view (showing it if it was hidden)
  const [focus, setFocus] = useState<{ id: string; n: number } | null>(null)
  const focusPod = (id: string) => {
    setHidden((h) => h.filter((x) => x !== id))
    setFocus((f) => ({ id, n: (f?.n ?? 0) + 1 }))
  }
  const togglePod = (id: string) => setHidden((h) => (h.includes(id) ? h.filter((x) => x !== id) : [...h, id]))

  const onRulerMode = (m: 'seasons' | 'years') => {
    if (m === years.rulerMode) return
    play.stopIfPlaying()
    years.setRulerMode(m)
    // year by year starts on the first picked year, in the season the ruler is on
    if (m === 'years' && steps.length) play.goStep(Math.max(0, stepIndex(steps, steps[0]!.year, seasonOf(yearStore.get()))), { instant: true })
  }
  const onBrand = () => {
    play.stopIfPlaying()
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
        onView={source.onView}
        live={live}
        colors={styleColors}
        picked={sighting}
        onPick={onPick}
      />
      <div className="shade-top" />
      <Toolbar
        onPlay={play.onPlay}
        onThemes={() => setThemesOpen(true)}
        onInfo={() => setInfoOpen(true)}
        onBrand={onBrand}
        themesOpen={themesOpen}
        playing={play.playing}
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
        <SubscriptionPicker sources={source.pickerSources} onShow={onShow} onWaiting={setWaiting} initial={source.first} />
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
        <StoryDeck story={story} badge={info.badge} onSeek={play.onSeek} home={home} onMoreCredits={() => setInfoOpen(true)} />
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
          <MonthTimeline counts={monthCounts} whaleDays={whaleDays} store={yearStore} countsName={`${info.name} sightings`} onSeek={play.onSeek} />
        </section>
      )}
      {yearMode ? <YearRuler steps={steps} index={stepAt} onStep={play.onStep} /> : <Ruler onSeek={play.onSeek} />}
      <RulerMode mode={years.rulerMode} onMode={onRulerMode} years={steps.length > 0} graph={graph} onGraph={setGraph} />
      <SightingCard picked={sighting} subscription={info.name} onClose={unpick} />
      {/* the only subscription fetched live is OBIS; the others ship with the page */}
      <LoadingOrca on={live && obis.status === 'loading'} />
      {data.years && picked && (
        <YearPicker
          key={info.id}
          open={yearsOpen}
          range={data.years}
          counts={years.yearCounts}
          picked={picked}
          onChange={years.setPicked}
          onClose={() => setYearsOpen(false)}
          color={info.color}
        />
      )}
      <ThemePicker open={themesOpen} theme={theme} onPick={setMapTheme} onClose={() => setThemesOpen(false)} getView={() => viewRef.current?.() ?? null} />
      {infoOpen && <InfoDialog story={story} obisTaken={obis.taken} onClose={closeInfo} />}
    </>
  )
}
