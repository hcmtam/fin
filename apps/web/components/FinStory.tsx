'use client'
import { gsap } from 'gsap'
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { prefersReducedMotion } from '@/lib/camera'
import type { StoryGeo } from '@/lib/geo'
import type { Story } from '@/lib/story'
import { mapThemeServerSnapshot, mapThemeSnapshot, setMapTheme, subscribeMapTheme } from '@/lib/mapTheme'
import { podColorsServerSnapshot, podColorsSnapshot, subscribePodColors } from '@/lib/podColors'
import { SOURCES, tracksOf } from '@/lib/sources'
import { loopDelta, wrapT } from '@/lib/year'
import { yearStore } from '@/lib/yearStore'
import { FinMap, type MapView } from './FinMap'
import { PodLegend } from './PodLegend'
import { Ruler } from './Ruler'
import { StoryDeck } from './StoryDeck'
import { SubscriptionPicker } from './SubscriptionPicker'
import { ThemePicker } from './ThemePicker'
import { Toolbar } from './Toolbar'

export type FinStoryProps = { geo: StoryGeo; story: Story }

export function FinStory({ geo, story }: FinStoryProps) {
  const [home, setHome] = useState(0)
  const [dotsOn, setDotsOn] = useState(true)
  const [themesOpen, setThemesOpen] = useState(false)
  const theme = useSyncExternalStore(subscribeMapTheme, mapThemeSnapshot, mapThemeServerSnapshot)
  const viewRef = useRef<(() => MapView) | null>(null)
  const [playing, setPlaying] = useState(false)
  const [infoOpen, setInfoOpen] = useState(false)
  // the subscription on the map; the picker hands it over once it has settled
  const [shown, setShown] = useState(0)
  const [waiting, setWaiting] = useState(false)
  const [hidden, setHidden] = useState<string[]>([])
  // saved colours (server render uses the defaults, so hydration matches)
  const podColors = useSyncExternalStore(subscribePodColors, podColorsSnapshot, podColorsServerSnapshot)
  const info = SOURCES[shown]!
  const data = geo.sources[info.id]!
  const colorOf = (id: string, fallback: string) => (podColors as Record<string, string>)[id] ?? fallback
  const groups = useMemo(() => info.groups.map((g) => ({ ...g, color: colorOf(g.id, g.color) })), [info, podColors]) // eslint-disable-line react-hooks/exhaustive-deps
  const tracks = useMemo(() => tracksOf(info).map((t) => ({ ...t, color: colorOf(t.id, t.color) })), [info, podColors]) // eslint-disable-line react-hooks/exhaustive-deps
  const pickerSources = useMemo(
    () => SOURCES.map((s) => ({ id: s.id, name: s.name, color: s.color, connected: geo.sources[s.id]?.connected ?? false })),
    [geo],
  )
  const onShow = useCallback((i: number) => {
    setShown(i)
    setHidden([])
  }, [])
  const togglePod = (id: string) => setHidden((h) => (h.includes(id) ? h.filter((x) => x !== id) : [...h, id]))
  const tween = useRef<gsap.core.Tween | null>(null)
  const infoClose = useRef<HTMLButtonElement>(null)

  const seekTween = useRef<gsap.core.Tween | null>(null)

  const stopPlay = useCallback(() => {
    tween.current?.kill()
    tween.current = null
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

  // Play runs the year round and round, two seconds a month, until stopped
  const onPlay = () => {
    if (tween.current) return stopPlay()
    seekTween.current?.kill()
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
      if (tween.current) stopPlay()
    }
    window.addEventListener('wheel', cancel, { passive: true })
    window.addEventListener('touchstart', cancel, { passive: true })
    return () => {
      window.removeEventListener('wheel', cancel)
      window.removeEventListener('touchstart', cancel)
      tween.current?.kill()
      tween.current = null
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
    if (tween.current) stopPlay()
    seek(t, opts)
  }

  const onBrand = () => {
    if (tween.current) stopPlay()
    setHome((h) => h + 1)
  }

  return (
    <>
      <FinMap
        tracks={tracks}
        nodes={data.nodes}
        sightings={data.sightings}
        hidden={hidden}
        dotsOn={dotsOn}
        theme={theme}
        viewRef={viewRef}
      />
      <div className="shade-top" />
      <Toolbar
        onPlay={onPlay}
        onToggleDots={() => setDotsOn((v) => !v)}
        onThemes={() => setThemesOpen(true)}
        onInfo={() => setInfoOpen(true)}
        onBrand={onBrand}
        dotsOn={dotsOn}
        themesOpen={themesOpen}
        playing={playing}
        years={data.years}
        color={info.color}
      />
      <div className="side">
        <div className="species" role="group" aria-labelledby="species-label">
          <div className="label" id="species-label">
            Species
          </div>
          <div className="name">Orcinus Orca</div>
        </div>
        <SubscriptionPicker sources={pickerSources} onShow={onShow} onWaiting={setWaiting} />
        <PodLegend groups={groups} hidden={hidden} onToggle={togglePod} waiting={waiting} />
      </div>
      <main className="story">
        <StoryDeck story={story} badge={info.badge} onSeek={onSeek} home={home} />
      </main>
      <Ruler counts={data.counts} onSeek={onSeek} />
      <ThemePicker
        open={themesOpen}
        theme={theme}
        onPick={setMapTheme}
        onClose={() => setThemesOpen(false)}
        getView={() => viewRef.current?.() ?? null}
        tracks={tracks}
        nodes={data.nodes}
        sightings={data.sightings}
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
            <p className="src">{story.attribution}</p>
            <button ref={infoClose} type="button" className="close" onClick={() => setInfoOpen(false)}>
              Close
            </button>
          </div>
        </div>
      )}
    </>
  )
}
