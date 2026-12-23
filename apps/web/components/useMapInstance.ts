import type { Map as MLMap } from 'maplibre-gl'
import { useEffect, useRef, type RefObject } from 'react'
import { MONTH_ZOOM, closeToCenter, prefersReducedMotion } from '@/lib/camera'
import type { View } from '@/lib/densityGrid'
import { themeSource, type MapTheme } from '@/lib/mapTheme'
import { monthAt, monthCenter, type MonthData } from '@/lib/monthCamera'
import type { YearStore } from '@/lib/yearStore'
import { ZoomLevelControl } from '@/lib/zoomLevel'
import type { PickedSighting } from './SightingCard'
import { addSharedLayers, dotNear, viewOf } from './mapLayers'
import type { MapDrawing } from './useMapDrawing'

export type MapView = { center: [number, number]; zoom: number }
type Live = MonthData & {
  theme: MapTheme
  styles: string[]
  onView?: (view: View) => void
  onPick?: (p: PickedSighting | null) => void
}

/** Flies to the month's centre at the month zoom, unless its dense area is still near the middle of the view. */
function flyToMonth(map: MLMap, data: MonthData, t: number) {
  const next = monthCenter(data, t)
  const box = map.getContainer().getBoundingClientRect()
  const mid = map.project(map.getCenter())
  const to = map.project(next)
  const stay = Math.abs(map.getZoom() - MONTH_ZOOM) < 0.01 && closeToCenter([mid.x, mid.y], [to.x, to.y], { w: box.width, h: box.height })
  if (!stay) map.flyTo({ center: next, zoom: MONTH_ZOOM, duration: prefersReducedMotion() ? 0 : 1800, essential: true })
}

/**
 * Creates the MapLibre map once maplibre has loaded, and follows the year: each store update moves
 * the drawing to the new time (once per frame), and a new month flies the camera. Clicks pick dots;
 * a settled map tells onView what is in view. A still map takes no input at all.
 */
export function useMapInstance(opts: {
  containerRef: RefObject<HTMLDivElement | null>
  attribRef: RefObject<HTMLDivElement | null>
  data: RefObject<Live>
  draw: MapDrawing
  store: YearStore
  viewRef?: { current: (() => MapView) | null }
  still?: boolean
}) {
  const mapRef = useRef<MLMap | null>(null)
  const loadedRef = useRef(false)
  const { containerRef, attribRef, data, draw, store, viewRef, still = false } = opts
  const { markerClsRef, shownThemeRef } = draw

  useEffect(() => {
    let cancelled = false
    let map: MLMap | null = null
    let raf = 0
    let unsubscribe = () => {}

    ;(async () => {
      const { default: maplibregl } = await import('maplibre-gl')
      if (cancelled || !containerRef.current) return
      const t0 = store.get()
      let month = monthAt(t0)
      const base = data.current.theme
      if (attribRef.current) attribRef.current.innerHTML = base.attribution // our own fixed strings
      map = new maplibregl.Map({
        container: containerRef.current,
        // Drag to pan, scroll to zoom (the story cards take their own wheel). On touch, one finger
        // scrolls the story and two fingers move the map. The camera re-fits when the month changes.
        interactive: !still,
        dragRotate: false,
        pitchWithRotate: false,
        touchPitch: false,
        scrollZoom: true,
        dragPan: { maxSpeed: 500, deceleration: 4000 }, // a short glide, not a fling out of the region
        maxBounds: [[-136, 40], [-112, 56]],
        cooperativeGestures: !still && window.matchMedia('(pointer: coarse)').matches,
        attributionControl: false, // drawn outside the map, in the corner over the ruler (attribRef)
        style: {
          version: 8,
          sources: { base: themeSource(base) },
          layers: [
            { id: 'bg', type: 'background', paint: { 'background-color': '#0a0807' } },
            { id: 'base', type: 'raster', source: 'base' },
          ],
        },
        // opens on the month's data at the month zoom, as each month change does
        center: monthCenter(data.current, t0),
        zoom: MONTH_ZOOM,
      })
      const m = map
      mapRef.current = m
      shownThemeRef.current = base.id
      if (viewRef)
        viewRef.current = () => {
          const c = m.getCenter()
          return { center: [c.lng, c.lat], zoom: m.getZoom() }
        }
      if (!still) {
        m.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right')
        m.addControl(new ZoomLevelControl(), 'top-right') // stacks under the zoom buttons
      }
      markerClsRef.current = maplibregl.Marker

      const render = (t: number) => {
        draw.time(m, t, loadedRef.current)
        // each month flies to where the shown source was that month, at a fixed zoom
        const mo = monthAt(t)
        if (mo !== month) {
          month = mo
          flyToMonth(m, data.current, t)
        }
      }

      m.on('load', () => {
        addSharedLayers(m, data.current.styles.includes('dots'))
        draw.source(m)
        draw.theme(m)
        loadedRef.current = true
        render(store.get())
        data.current.onView?.(viewOf(m))
      })
      // a click on a dot picks its sighting (the detail card) and centres the map on it; a click elsewhere lets go
      m.on('click', (e) => {
        if (still || !loadedRef.current) return
        const f = dotNear(m, e.point)
        if (!f) return data.current.onPick?.(null)
        const pr = f.properties as { m: number; y: number; d?: string; inat?: number }
        const at = (f.geometry as GeoJSON.Point).coordinates as [number, number]
        // bring the clicked sighting to the middle of the map, keeping the zoom
        m.easeTo({ center: at, duration: prefersReducedMotion() ? 0 : 600, essential: true })
        data.current.onPick?.({
          at,
          m: pr.m,
          y: pr.y,
          ...(pr.d ? { d: pr.d } : {}),
          ...(typeof pr.inat === 'number' ? { inat: pr.inat } : {}),
        })
      })
      m.on('mousemove', (e) => {
        if (still || !loadedRef.current) return
        m.getCanvas().style.cursor = dotNear(m, e.point) ? 'pointer' : ''
      })
      // once the map settles: the grid fills the new view, and a live source fetches what is in it
      m.on('moveend', () => {
        if (!loadedRef.current) return
        draw.cells(m, store.get())
        data.current.onView?.(viewOf(m))
      })
      // coalesce any number of store updates into one map update per frame
      unsubscribe = store.subscribe(() => {
        if (!raf)
          raf = requestAnimationFrame(() => {
            raf = 0
            render(store.get())
          })
      })
    })()

    return () => {
      cancelled = true
      unsubscribe()
      cancelAnimationFrame(raf)
      loadedRef.current = false
      mapRef.current = null
      if (viewRef) viewRef.current = null
      map?.remove()
      map = null
    }
  }, [store]) // eslint-disable-line react-hooks/exhaustive-deps

  return { mapRef, loadedRef }
}
