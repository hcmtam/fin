'use client'
import type { Map as MLMap } from 'maplibre-gl'
import { useEffect, useRef } from 'react'
import { THEMES, themeSource, themeThumb, type MapTheme } from '@/lib/mapTheme'
import { swapBase } from './mapLayers'
import type { MapView } from './useMapInstance'

export type ThemePickerProps = {
  open: boolean
  theme: MapTheme
  /** a click is the choice: the map changes at once */
  onPick: (id: string) => void
  onClose: () => void
  /** where the main map is, so the preview opens there */
  getView?: () => MapView | null
}

/** The map theme modal: slides down from the top, a live preview of the base map on the left, the themes on the right. */
export function ThemePicker({ open, theme, onPick, onClose, getView }: ThemePickerProps) {
  const sheetRef = useRef<HTMLElement>(null)
  const pmapEl = useRef<HTMLDivElement>(null)
  const pmap = useRef<MLMap | null>(null)
  const ready = useRef(false)
  const returnTo = useRef<HTMLElement | null>(null)
  const live = useRef({ theme, getView, onClose })
  useEffect(() => {
    live.current = { theme, getView, onClose }
  })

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
      if (ready.current) swapBase(pmap.current, live.current.theme)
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
          ready.current = true
          swapBase(map, live.current.theme)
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
