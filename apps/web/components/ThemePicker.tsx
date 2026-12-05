'use client'
import type { GeoJSONSource, Map as MLMap } from 'maplibre-gl'
import { useEffect, useRef } from 'react'
import type { SourceData } from '@/lib/geo'
import { fullCollection } from '@/lib/mapData'
import { THEMES, themeSource, themeThumb, type MapTheme } from '@/lib/mapTheme'
import type { PathNode } from '@/lib/year'
import { SEASONS } from '@/lib/year'
import { swapBase, type MapTrack, type MapView } from './FinMap'

export type ThemePickerProps = {
  open: boolean
  theme: MapTheme
  /** a click is the choice: the map changes at once */
  onPick: (id: string) => void
  onClose: () => void
  /** where the main map is, so the preview opens there */
  getView?: () => MapView | null
  tracks: MapTrack[]
  nodes: Record<string, PathNode[]>
  sightings: SourceData['sightings']
}

/** The map theme modal: slides down from the top, a live preview on the left, the themes on the right. */
export function ThemePicker({ open, theme, onPick, onClose, getView, tracks, nodes, sightings }: ThemePickerProps) {
  const sheetRef = useRef<HTMLElement>(null)
  const pmapEl = useRef<HTMLDivElement>(null)
  const pmap = useRef<MLMap | null>(null)
  const ready = useRef(false)
  const returnTo = useRef<HTMLElement | null>(null)
  const live = useRef({ theme, tracks, nodes, sightings, getView, onClose })
  useEffect(() => {
    live.current = { theme, tracks, nodes, sightings, getView, onClose }
  })

  const fillData = (map: MLMap) => {
    const { tracks, nodes, sightings } = live.current
    const ids = tracks.map((t) => t.id)
    const color =
      tracks.length === 0
        ? '#ffffff'
        : (['match', ['get', 'pod'], ...tracks.flatMap((t) => [t.id, t.color]), tracks[0]!.color] as unknown as string)
    ;(map.getSource('path') as GeoJSONSource).setData(fullCollection(nodes, ids))
    ;(map.getSource('dots') as GeoJSONSource).setData(sightings)
    map.setPaintProperty('path', 'line-color', color)
    map.setPaintProperty('glow', 'line-color', color)
  }

  // open: remember focus, start the preview where the main map is
  useEffect(() => {
    if (!open) return
    returnTo.current = document.activeElement as HTMLElement | null
    let cancelled = false
    const focusPicked = setTimeout(() => {
      pmap.current?.resize()
      sheetRef.current?.querySelector<HTMLElement>('[aria-checked="true"]')?.focus()
    }, 50)
    const view = live.current.getView?.() ?? null
    if (pmap.current) {
      if (view) pmap.current.jumpTo(view)
      if (ready.current) {
        swapBase(pmap.current, live.current.theme)
        fillData(pmap.current)
      }
    } else
      (async () => {
        let maplibregl: typeof import('maplibre-gl')
        try {
          maplibregl = (await import('maplibre-gl')).default
        } catch {
          return
        }
        if (cancelled || !pmapEl.current || pmap.current) return
        let map: MLMap
        try {
          map = new maplibregl.Map({
            container: pmapEl.current,
            ...(view ?? { center: [-123.35, 48.62] as [number, number], zoom: 8 }),
            dragRotate: false,
            pitchWithRotate: false,
            attributionControl: false,
            style: {
              version: 8,
              sources: { base: themeSource(live.current.theme) },
              layers: [
                { id: 'bg', type: 'background', paint: { 'background-color': '#0a0807' } },
                { id: 'base', type: 'raster', source: 'base' },
              ],
            },
          })
        } catch {
          return // no WebGL (tests, old devices): the list still works
        }
        pmap.current = map
        map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right')
        map.on('load', () => {
          const empty = { type: 'FeatureCollection' as const, features: [] }
          map.addSource('path', { type: 'geojson', data: empty })
          map.addSource('dots', { type: 'geojson', data: empty })
          map.addLayer({ id: 'glow', type: 'line', source: 'path', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-width': 12, 'line-opacity': 0.25, 'line-blur': 6 } })
          map.addLayer({ id: 'path', type: 'line', source: 'path', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-width': 3 } })
          map.addLayer({
            id: 'dots',
            type: 'circle',
            source: 'dots',
            paint: {
              'circle-radius': 4,
              'circle-color': ['match', ['get', 's'], 0, SEASONS[0].color, 1, SEASONS[1].color, 2, SEASONS[2].color, SEASONS[3].color],
              'circle-opacity': 0.55,
              'circle-stroke-color': '#0a0807',
              'circle-stroke-width': 1,
            },
          })
          ready.current = true
          swapBase(map, live.current.theme)
          fillData(map)
        })
      })()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') live.current.onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => {
      cancelled = true
      clearTimeout(focusPicked)
      window.removeEventListener('keydown', onKey)
      returnTo.current?.focus()
    }
  }, [open])

  // a pick while open: the preview follows
  useEffect(() => {
    if (pmap.current && ready.current) swapBase(pmap.current, theme)
  }, [theme])

  useEffect(
    () => () => {
      pmap.current?.remove()
      pmap.current = null
      ready.current = false
    },
    [],
  )

  const i = THEMES.findIndex((t) => t.id === theme.id)
  const pickAt = (k: number) => {
    const t = THEMES[(k + THEMES.length) % THEMES.length]!
    onPick(t.id)
    sheetRef.current?.querySelector<HTMLElement>(`[data-id="${t.id}"]`)?.focus()
  }
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowRight') {
      e.preventDefault()
      pickAt(i + 1)
    } else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') {
      e.preventDefault()
      pickAt(i - 1)
    }
  }

  return (
    <>
      <div className={`theme-backdrop${open ? ' open' : ''}`} onClick={onClose} />
      <section
        ref={sheetRef}
        className={`theme-sheet${open ? ' open' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="theme-h"
        aria-hidden={!open}
        inert={!open}
      >
        <header>
          <h2 id="theme-h">Select Map theme</h2>
          <button type="button" className="x" aria-label="Close" onClick={onClose}>
            ×
          </button>
        </header>
        <div className="preview">
          <div className="plabel">{theme.name}</div>
          <div ref={pmapEl} className="pmap" />
        </div>
        <div className="picker">
          <div className="opts" role="radiogroup" aria-label="Map themes" onKeyDown={onKeyDown}>
            {THEMES.map((t) => (
              <button
                key={t.id}
                type="button"
                className="opt"
                role="radio"
                data-id={t.id}
                aria-checked={t.id === theme.id}
                tabIndex={t.id === theme.id ? 0 : -1}
                onClick={() => onPick(t.id)}
              >
                <span className="thumb">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img alt="" src={themeThumb(t)} loading="lazy" />
                </span>
                <span className="nm">{t.name}</span>
              </button>
            ))}
          </div>
        </div>
      </section>
    </>
  )
}
