'use client'
import 'maplibre-gl/dist/maplibre-gl.css'
import type { ExpressionSpecification, GeoJSONSource, Map as MLMap, Marker } from 'maplibre-gl'
import { useEffect, useRef } from 'react'
import { MONTH_ZOOM, cameraOn, centerOf, closeToCenter, densestCenter, headCenter, monthBounds, podBounds, prefersReducedMotion, seasonBounds, type Bounds, type LngLat } from '@/lib/camera'
import { GRID_LEVEL, MAX_EMPTY_CELLS, cellCount, cellRange, densityGrid, type View } from '@/lib/densityGrid'
import type { SourceData } from '@/lib/geo'
import { dotsFilter, drawnCollection, fullCollection } from '@/lib/mapData'
import { themeSource, type MapTheme } from '@/lib/mapTheme'
import { ZoomLevelControl } from '@/lib/zoomLevel'
import type { Style } from '@/lib/presentation'
import { gesturePinchZoom, isPinch, wheelPinchZoom } from '@/lib/pinch'
import { DEFAULT_STYLE_COLORS, heatStops, type StyleColors } from '@/lib/styleColors'
import { headAt, seasonMonths, seasonOf, seasonStart, type PathNode, type Season } from '@/lib/year'
import { yearStore as defaultStore, type YearStore } from '@/lib/yearStore'
import type { PickedSighting } from './SightingCard'

const monthAt = (t: number) => Math.max(0, Math.min(11, Math.floor(t)))
const vis = (on: boolean) => (on ? 'visible' : 'none')
export type MapTrack = { id: string; color: string }
/** glow colour per track; match needs a pair, so a single track gets its colour twice */
const trackColor = (tracks: MapTrack[]): ExpressionSpecification | string =>
  tracks.length === 0 ? '#ffffff' : (['match', ['get', 'pod'], ...tracks.flatMap((t) => [t.id, t.color]), tracks[0]!.color] as unknown as ExpressionSpecification)
const idIn = (ids: string[]): ExpressionSpecification => ['in', ['get', 'pod'], ['literal', ids]]
const trackLayers = (id: string) => [`full-${id}`, `drawn-${id}`, `drawn-${id}-inferred`]

/** Replace the base raster in place, keeping it under everything else. */
export function swapBase(map: MLMap, theme: MapTheme) {
  const above = map.getStyle().layers[map.getStyle().layers.findIndex((l) => l.id === 'base') + 1]?.id
  if (map.getLayer('base')) map.removeLayer('base')
  if (map.getSource('base')) map.removeSource('base')
  map.addSource('base', themeSource(theme))
  map.addLayer({ id: 'base', type: 'raster', source: 'base' }, above)
}

/** The clicked sighting's marker: a glow that beats once and sends out a ring (CSS .pick-star). */
function pickEl(): HTMLDivElement {
  const el = document.createElement('div')
  el.className = 'pick-star'
  el.setAttribute('aria-hidden', 'true')
  el.innerHTML = '<span class="glow"></span><span class="core"></span><span class="ring"></span>'
  return el
}

/** a tap needs some slack around a 4px dot */
const PICK_SLOP = 6

function orcaEl(color: string): HTMLDivElement {
  const el = document.createElement('div')
  el.className = 'orca'
  el.setAttribute('aria-hidden', 'true')
  el.style.setProperty('--c', color)
  el.innerHTML =
    '<svg viewBox="0 0 34 34"><path d="M5 21c3-7 11-10 18-8l4-5 1 7c2 1 3 3 2 5-6 3-17 4-25 1z" fill="#fff"/></svg>'
  return el
}

export type FinMapProps = {
  /** the tracks of the shown source, in drawing order, with their colours */
  tracks: MapTrack[]
  /** path nodes by track id */
  nodes: Record<string, PathNode[]>
  sightings: SourceData['sightings']
  /** track ids switched off in the legend */
  hidden?: string[]
  /** the base map */
  theme: MapTheme
  /** how the source is drawn: any mix of path, heat map and dots */
  styles?: Style[]
  /** bring one pod's data into view; bump n to do it again */
  focus?: { id: string; n: number } | null
  /** told the map's view each time it settles (live sources fetch what is in view) */
  onView?: (view: View) => void
  /** heat map and dot colours (Edit Styles) */
  colors?: StyleColors
  /** the data follows the view (a live source): don't re-frame the map when it arrives */
  live?: boolean
  /** filled with a reader for the map's camera (the theme preview opens there) */
  viewRef?: { current: (() => MapView) | null }
  /** the clicked sighting, marked on the map */
  picked?: PickedSighting | null
  /** a dot clicked (its sighting), or the map clicked away from the dots (null) */
  onPick?: (p: PickedSighting | null) => void
  store?: YearStore
}
export type MapView = { center: [number, number]; zoom: number }

const NONE: string[] = []
const DEFAULT_STYLES: Style[] = ['path', 'dots']

export function FinMap({ tracks, nodes, sightings, hidden = NONE, theme, styles = DEFAULT_STYLES, focus = null, onView, live = false, colors = DEFAULT_STYLE_COLORS, viewRef, picked = null, onPick, store = defaultStore }: FinMapProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const attribRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<MLMap | null>(null)
  const loadedRef = useRef(false)
  const markersRef = useRef(new Map<string, Marker>())
  const MarkerRef = useRef<typeof Marker | null>(null)
  const layerIds = useRef<string[]>([])
  const shownTheme = useRef<string | null>(null)
  const showTheme = useRef((map: MLMap) => {
    const t = data.current.theme
    if (shownTheme.current === t.id) return
    swapBase(map, t)
    shownTheme.current = t.id
    if (attribRef.current) attribRef.current.innerHTML = t.attribution
  })
  const pickRef = useRef<Marker | null>(null)
  const data = useRef({ tracks, nodes, sightings, hidden, theme, styles, onView, live, colors, onPick })
  useEffect(() => {
    data.current = { tracks, nodes, sightings, hidden, theme, styles, onView, live, colors, onPick }
  }, [tracks, nodes, sightings, hidden, theme, styles, onView, live, colors, onPick])
  const viewOf = (map: MLMap): View => {
    const b = map.getBounds()
    return [b.getWest(), b.getSouth(), b.getEast(), b.getNorth()]
  }

  /** The shown source's sightings and path in the month at t; the season's box when it has none. */
  const frameAt = (t: number): Bounds => {
    const { tracks, nodes, sightings, hidden } = data.current
    const m = monthAt(t)
    const ids = tracks.map((x) => x.id).filter((id) => !hidden.includes(id))
    const pts = sightings.features.map((f) => ({ m: f.properties.m, pod: f.properties.pod, at: f.geometry.coordinates as [number, number] }))
    return monthBounds(m, nodes, ids, pts) ?? seasonBounds[seasonOf(m) as Season]
  }
  const frameRef = useRef(frameAt)
  useEffect(() => {
    frameRef.current = frameAt
  })

  /**
   * A month's centre: where most of its visible sightings are (the densest cluster); else, for a month
   * with none, the orca icon at mid-month, or the middle of the month's data (or the season's box).
   */
  const monthCenter = (t: number): LngLat => {
    const { tracks, nodes, sightings, hidden } = data.current
    const m = monthAt(t)
    const ids = tracks.map((x) => x.id).filter((id) => !hidden.includes(id))
    const pts = sightings.features.map((f) => ({ m: f.properties.m, pod: f.properties.pod, at: f.geometry.coordinates as [number, number] }))
    return densestCenter(m, ids, pts) ?? headCenter(nodes, ids, m + 0.5) ?? centerOf(frameAt(t))
  }
  const centerRef = useRef(monthCenter)
  useEffect(() => {
    centerRef.current = monthCenter
  })

  /**
   * The heat map as a density grid: the visible sightings in the ruler's season, counted in
   * fixed cells on the map's tile grid (about 1.6 km, the same at every zoom), in a blue ramp. The
   * grid covers the view: empty cells show a faint blue, busier cells are brighter. Cells touch, no outline.
   */
  const drawnCells = useRef('')
  const drawCells = useRef((map: MLMap, t: number, force = false) => {
    const { sightings, tracks, hidden } = data.current
    const season = seasonOf(t)
    const view = viewOf(map)
    // empty cells across the view, unless zoomed so far out that there would be too many
    const fill = cellCount(view, GRID_LEVEL) <= MAX_EMPTY_CELLS
    const key = `${season}|${fill ? cellRange(view, GRID_LEVEL).join(',') : ''}`
    if (!force && drawnCells.current === key) return
    drawnCells.current = key
    const shown = tracks.map((x) => x.id).filter((id) => !hidden.includes(id))
    const months = seasonMonths(t)
    const pts = sightings.features
      .filter((f) => months.includes(f.properties.m) && (f.properties.pod === null || shown.includes(f.properties.pod)))
      .map((f) => f.geometry.coordinates as [number, number])
    const { cells, max } = densityGrid(pts, GRID_LEVEL, fill ? view : undefined)
    ;(map.getSource('cells') as GeoJSONSource).setData(cells)
    const [none, low, mid, high, top] = heatStops(data.current.colors.heat)
    map.setPaintProperty('cells', 'fill-color', [
      'case', ['==', ['get', 'n'], 0], none,
      ['interpolate', ['linear'], ['get', 'n'],
        1, low, Math.max(2, max * 0.35), mid, Math.max(3, max * 0.75), high, Math.max(4, max), top],
    ] as unknown as ExpressionSpecification)
  })

  /**
   * Shows the chosen styles: the path (lines, glow and the orca markers), the heat map and the dots
   * With others on, the heat map steps back.
   */
  const applyStyles = useRef((map: MLMap) => {
    const { styles, tracks, hidden, colors } = data.current
    const path = styles.includes('path')
    for (const tr of tracks) {
      const v = vis(path && !hidden.includes(tr.id))
      for (const id of trackLayers(tr.id)) if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', v)
      const m = markersRef.current.get(tr.id)
      if (m) m.getElement().hidden = !(path && !hidden.includes(tr.id))
    }
    map.setLayoutProperty('glow', 'visibility', vis(path))
    map.setLayoutProperty('dots', 'visibility', vis(styles.includes('dots')))
    map.setLayoutProperty('halo', 'visibility', vis(styles.includes('dots')))
    const heat = vis(styles.includes('heat'))
    map.setLayoutProperty('cells', 'visibility', heat)
    map.setPaintProperty('cells', 'fill-opacity', styles.length === 1 ? 1 : 0.7)
    const d = colors.dots
    const dotColor = ['match', ['get', 's'], 0, d[0], 1, d[1], 2, d[2], d[3]] as unknown as ExpressionSpecification
    map.setPaintProperty('dots', 'circle-color', dotColor)
    map.setPaintProperty('halo', 'circle-color', dotColor)
  })

  /** Puts the current source on the map: data, one set of line layers per track, and markers. */
  const applySource = useRef((map: MLMap) => {
    const { tracks, nodes, sightings, hidden, styles } = data.current
    const t = store.get()
    const ids = tracks.map((x) => x.id)
    const path = styles.includes('path')
    const on = (id: string) => !hidden.includes(id)
    const drawn = (id: string) => path && on(id)
    const shownIds = ids.filter(on)
    for (const id of layerIds.current) if (map.getLayer(id)) map.removeLayer(id)
    layerIds.current = []
    ;(map.getSource('full') as GeoJSONSource).setData(fullCollection(nodes, ids))
    ;(map.getSource('drawn') as GeoJSONSource).setData(drawnCollection(nodes, ids, t, seasonStart(t)))
    ;(map.getSource('dots') as GeoJSONSource).setData(sightings)
    for (const tr of tracks) {
      map.addLayer(
        {
          id: `full-${tr.id}`,
          type: 'line',
          source: 'full',
          filter: ['==', ['get', 'pod'], tr.id],
          layout: { visibility: vis(drawn(tr.id)) },
          paint: { 'line-color': tr.color, 'line-opacity': 0.35, 'line-width': 1.5, 'line-dasharray': [2, 3] },
        },
        'halo', // under the dots and their glow
      )
      // a dasharray can't be data-driven, so inferred runs get their own layer
      map.addLayer({
        id: `drawn-${tr.id}`,
        type: 'line',
        source: 'drawn',
        filter: ['all', ['==', ['get', 'pod'], tr.id], ['==', ['get', 'inferred'], false]],
        layout: { 'line-cap': 'round', 'line-join': 'round', visibility: vis(drawn(tr.id)) },
        paint: { 'line-color': tr.color, 'line-width': 4 },
      })
      map.addLayer({
        id: `drawn-${tr.id}-inferred`,
        type: 'line',
        source: 'drawn',
        filter: ['all', ['==', ['get', 'pod'], tr.id], ['==', ['get', 'inferred'], true]],
        layout: { 'line-join': 'round', visibility: vis(drawn(tr.id)) },
        paint: { 'line-color': tr.color, 'line-width': 2, 'line-dasharray': [2, 2] },
      })
      layerIds.current.push(...trackLayers(tr.id))
    }
    map.setFilter('glow', idIn(shownIds))
    map.setPaintProperty('glow', 'line-color', trackColor(tracks))
    map.setFilter('dots', dotsFilter(t, shownIds))
    map.setFilter('halo', dotsFilter(t, shownIds))
    drawCells.current(map, t, true)
    applyStyles.current(map)

    const markers = markersRef.current
    for (const m of markers.values()) m.remove()
    markers.clear()
    const MarkerCls = MarkerRef.current
    if (MarkerCls)
      for (const tr of tracks) {
        const at = headAt(nodes[tr.id] ?? [], t)
        if (!at) continue
        const el = orcaEl(tr.color)
        el.hidden = !drawn(tr.id)
        markers.set(tr.id, new MarkerCls({ element: el }).setLngLat(at).addTo(map))
      }
  })

  useEffect(() => {
    let cancelled = false
    let map: MLMap | null = null
    let raf = 0
    let resizeTimer: ReturnType<typeof setTimeout> | undefined
    let unsubscribe = () => {}
    const onResize = () => {
      clearTimeout(resizeTimer)
      resizeTimer = setTimeout(() => {
        if (!map) return
        map.jumpTo({ center: centerRef.current(store.get()), zoom: MONTH_ZOOM }) // jump, as in the preview
      }, 150)
    }

    // A trackpad pinch zooms the map wherever it lands (story cards, ruler, legend), never the
    // page, so the controls keep their size. Registered before the map loads so the page never zooms.
    const zoomAt = (zoom: number, x: number, y: number) => {
      if (!map) return
      const r = map.getContainer().getBoundingClientRect()
      map.easeTo({ zoom, duration: 0, around: map.unproject([x - r.left, y - r.top]) })
    }
    const onWheel = (e: WheelEvent) => {
      if (!isPinch(e)) return
      e.preventDefault()
      if (map?.getContainer().contains(e.target as Node)) return // over the map, its own scroll zoom handles it
      if (map) zoomAt(wheelPinchZoom(map.getZoom(), e), e.clientX, e.clientY)
    }
    // Safari sends gesture events instead of ctrl-wheel
    type Gesture = Event & { scale: number; clientX: number; clientY: number }
    let gestureStart = 0
    const onGestureStart = (e: Event) => {
      e.preventDefault()
      gestureStart = map?.getZoom() ?? 0
    }
    const onGestureChange = (e: Event) => {
      e.preventDefault()
      const g = e as Gesture
      zoomAt(gesturePinchZoom(gestureStart, g.scale), g.clientX, g.clientY)
    }
    const block = (e: Event) => e.preventDefault()
    window.addEventListener('wheel', onWheel, { passive: false })
    window.addEventListener('gesturestart', onGestureStart)
    window.addEventListener('gesturechange', onGestureChange)
    window.addEventListener('gestureend', block)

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
        dragRotate: false,
        pitchWithRotate: false,
        touchPitch: false,
        scrollZoom: true,
        dragPan: { maxSpeed: 500, deceleration: 4000 }, // a short glide, not a fling out of the region
        maxBounds: [[-136, 40], [-112, 56]],
        cooperativeGestures: window.matchMedia('(pointer: coarse)').matches,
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
        center: centerRef.current(t0),
        zoom: MONTH_ZOOM,
      })
      mapRef.current = map
      shownTheme.current = base.id
      if (viewRef)
        viewRef.current = () => {
          const c = map!.getCenter()
          return { center: [c.lng, c.lat], zoom: map!.getZoom() }
        }
      map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right')
      map.addControl(new ZoomLevelControl(), 'top-right') // stacks under the zoom buttons

      MarkerRef.current = maplibregl.Marker

      const render = (t: number) => {
        if (!map) return
        const { tracks, nodes, hidden } = data.current
        for (const tr of tracks) {
          const at = headAt(nodes[tr.id] ?? [], t)
          if (at) markersRef.current.get(tr.id)?.setLngLat(at)
        }
        if (loadedRef.current) {
          const ids = tracks.map((x) => x.id)
          ;(map.getSource('drawn') as GeoJSONSource).setData(drawnCollection(nodes, ids, t, seasonStart(t)))
          const shown = ids.filter((id) => !hidden.includes(id))
          map.setFilter('dots', dotsFilter(t, shown))
          map.setFilter('halo', dotsFilter(t, shown))
          drawCells.current(map, t)
        }
        // each month flies to where the shown source was that month, at a fixed zoom
        const m = monthAt(t)
        if (m !== month) {
          month = m
          // stay put when the month's dense area is still near the middle of the view at month zoom
          const next = centerRef.current(t)
          const box = map.getContainer().getBoundingClientRect()
          const mid = map.project(map.getCenter())
          const to = map.project(next)
          const stay = Math.abs(map.getZoom() - MONTH_ZOOM) < 0.01 && closeToCenter([mid.x, mid.y], [to.x, to.y], { w: box.width, h: box.height })
          if (!stay) map.flyTo({ center: next, zoom: MONTH_ZOOM, duration: prefersReducedMotion() ? 0 : 1800, essential: true })
        }
      }

      map.on('load', () => {
        if (!map) return
        const empty = { type: 'FeatureCollection' as const, features: [] }
        map.addSource('full', { type: 'geojson', data: empty })
        map.addSource('drawn', { type: 'geojson', data: empty })
        map.addSource('dots', { type: 'geojson', data: empty })
        map.addSource('cells', { type: 'geojson', data: empty })
        // shared layers; each source's own line layers go in around them (applySource). The heat
        // map's grid goes first, under everything, so path and dots read on top of it.
        map.addLayer({ id: 'cells', type: 'fill', source: 'cells', paint: { 'fill-opacity': 1, 'fill-antialias': false } }) // no seams between cells
        // neon dots: a soft halo under each solid dot makes the bright season colours glow
        map.addLayer({
          id: 'halo',
          type: 'circle',
          source: 'dots',
          layout: { visibility: vis(data.current.styles.includes('dots')) },
          paint: { 'circle-radius': 10, 'circle-blur': 1, 'circle-opacity': 0.55 },
        })
        map.addLayer({
          id: 'dots',
          type: 'circle',
          source: 'dots',
          layout: { visibility: vis(data.current.styles.includes('dots')) },
          paint: {
            'circle-radius': 4,
            'circle-opacity': 1,
            'circle-stroke-color': '#0a0807',
            'circle-stroke-width': 0.6,
          },
        })
        map.addLayer({
          id: 'glow',
          type: 'line',
          source: 'drawn',
          layout: { 'line-cap': 'round', 'line-join': 'round' },
          paint: { 'line-width': 12, 'line-opacity': 0.25, 'line-blur': 6 },
        })
        applySource.current(map)
        showTheme.current(map)
        loadedRef.current = true
        render(store.get())
        data.current.onView?.(viewOf(map))
      })
      // a click on a dot picks its sighting (the detail card) and centres the map on it; a click elsewhere lets go
      const dotsAt = (pt: { x: number; y: number }) =>
        map!.getLayer('dots') && map!.getLayoutProperty('dots', 'visibility') !== 'none'
          ? map!.queryRenderedFeatures(
              [
                [pt.x - PICK_SLOP, pt.y - PICK_SLOP],
                [pt.x + PICK_SLOP, pt.y + PICK_SLOP],
              ],
              { layers: ['dots'] },
            )
          : []
      map.on('click', (e) => {
        if (!map || !loadedRef.current) return
        const hit = dotsAt(e.point)
        // the nearest dot under the tap
        const f = hit.sort((a, b) => {
          const d = (g: (typeof hit)[number]) => {
            const q = map!.project((g.geometry as GeoJSON.Point).coordinates as [number, number])
            return (q.x - e.point.x) ** 2 + (q.y - e.point.y) ** 2
          }
          return d(a) - d(b)
        })[0]
        if (!f) return data.current.onPick?.(null)
        const pr = f.properties as { m: number; y: number; d?: string; inat?: number }
        const at = (f.geometry as GeoJSON.Point).coordinates as [number, number]
        // bring the clicked sighting to the middle of the map, keeping the zoom
        map.easeTo({ center: at, duration: prefersReducedMotion() ? 0 : 600, essential: true })
        data.current.onPick?.({
          at,
          m: pr.m,
          y: pr.y,
          ...(pr.d ? { d: pr.d } : {}),
          ...(typeof pr.inat === 'number' ? { inat: pr.inat } : {}),
        })
      })
      map.on('mousemove', (e) => {
        if (!map || !loadedRef.current) return
        map.getCanvas().style.cursor = dotsAt(e.point).length ? 'pointer' : ''
      })

      // once the map settles: the grid fills the new view, and a live source fetches what is in it
      map.on('moveend', () => {
        if (!map || !loadedRef.current) return
        drawCells.current(map, store.get())
        data.current.onView?.(viewOf(map))
      })

      // coalesce any number of store updates into one map update per frame
      unsubscribe = store.subscribe(() => {
        if (!raf)
          raf = requestAnimationFrame(() => {
            raf = 0
            render(store.get())
          })
      })
      window.addEventListener('resize', onResize)
    })()

    return () => {
      cancelled = true
      unsubscribe()
      cancelAnimationFrame(raf)
      clearTimeout(resizeTimer)
      window.removeEventListener('resize', onResize)
      window.removeEventListener('wheel', onWheel)
      window.removeEventListener('gesturestart', onGestureStart)
      window.removeEventListener('gesturechange', onGestureChange)
      window.removeEventListener('gestureend', block)
      loadedRef.current = false
      pickRef.current?.remove()
      pickRef.current = null
      mapRef.current = null
      if (viewRef) viewRef.current = null
      map?.remove()
      map = null
    }
  }, [store]) // eslint-disable-line react-hooks/exhaustive-deps

  // a style toggled, or a new source colour
  useEffect(() => {
    const map = mapRef.current
    if (!map || !loadedRef.current) return
    applyStyles.current(map)
    drawCells.current(map, store.get(), true)
  }, [styles, colors, store])

  // a new source, a colour change or a legend toggle: rebuild the track layers and markers
  useEffect(() => {
    const map = mapRef.current
    if (map && loadedRef.current) applySource.current(map)
  }, [tracks, nodes, sightings, hidden])

  // a new source: fly to where it was in the current month (a live source's data follows the map instead)
  useEffect(() => {
    const map = mapRef.current
    if (!map || !loadedRef.current || data.current.live) return
    const c = cameraOn(frameRef.current(store.get()), { w: window.innerWidth }, prefersReducedMotion())
    map.fitBounds(c.bounds, { padding: c.padding, duration: c.duration, maxZoom: 10, essential: true })
  }, [nodes, sightings, store])

  // a pod's name or icon in the legend: fit its data this month (or its year)
  useEffect(() => {
    const map = mapRef.current
    if (!map || !focus) return
    const { nodes, sightings } = data.current
    const pts = sightings.features.map((f) => ({ m: f.properties.m, pod: f.properties.pod, at: f.geometry.coordinates as [number, number] }))
    const b = podBounds(monthAt(store.get()), focus.id, nodes, pts)
    if (!b) return
    const c = cameraOn(b, { w: window.innerWidth }, prefersReducedMotion())
    map.fitBounds(c.bounds, { padding: c.padding, duration: c.duration, maxZoom: 10, essential: true })
  }, [focus, store])

  // the picked sighting: mark it (the marker class arrives with the map, before any click can)
  useEffect(() => {
    const map = mapRef.current
    const MarkerCls = MarkerRef.current
    if (!picked) {
      pickRef.current?.remove()
      return
    }
    if (!map || !MarkerCls) return
    pickRef.current ??= new MarkerCls({ element: pickEl() })
    pickRef.current.setLngLat(picked.at).addTo(map)
  }, [picked])

  // a new theme: swap the base tiles under the data (once loaded; the load handler catches up)
  useEffect(() => {
    const map = mapRef.current
    if (map && loadedRef.current) showTheme.current(map)
  }, [theme])

  return (
    <>
      <div ref={containerRef} className="map" aria-hidden="true" />
      <div ref={attribRef} className="attrib" />
    </>
  )
}
