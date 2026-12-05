'use client'
import 'maplibre-gl/dist/maplibre-gl.css'
import type { ExpressionSpecification, GeoJSONSource, Map as MLMap, Marker } from 'maplibre-gl'
import { useEffect, useRef } from 'react'
import { cameraOn, monthBounds, prefersReducedMotion, seasonBounds, type Bounds } from '@/lib/camera'
import type { SourceData } from '@/lib/geo'
import { dotsFilter, drawnCollection, fullCollection } from '@/lib/mapData'
import { themeSource, type MapTheme } from '@/lib/mapTheme'
import { gesturePinchZoom, isPinch, wheelPinchZoom } from '@/lib/pinch'
import { SEASONS, headAt, seasonOf, type PathNode, type Season } from '@/lib/year'
import { yearStore as defaultStore, type YearStore } from '@/lib/yearStore'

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
  dotsOn: boolean
  /** the base map */
  theme: MapTheme
  /** filled with a reader for the map's camera (the theme preview opens there) */
  viewRef?: { current: (() => MapView) | null }
  store?: YearStore
}
export type MapView = { center: [number, number]; zoom: number }

const NONE: string[] = []

export function FinMap({ tracks, nodes, sightings, hidden = NONE, dotsOn, theme, viewRef, store = defaultStore }: FinMapProps) {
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
  const data = useRef({ tracks, nodes, sightings, hidden, dotsOn, theme })
  useEffect(() => {
    data.current = { tracks, nodes, sightings, hidden, dotsOn, theme }
  }, [tracks, nodes, sightings, hidden, dotsOn, theme])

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

  /** Puts the current source on the map: data, one set of line layers per track, and markers. */
  const applySource = useRef((map: MLMap) => {
    const { tracks, nodes, sightings, hidden } = data.current
    const t = store.get()
    const ids = tracks.map((x) => x.id)
    const on = (id: string) => !hidden.includes(id)
    const shownIds = ids.filter(on)
    for (const id of layerIds.current) if (map.getLayer(id)) map.removeLayer(id)
    layerIds.current = []
    ;(map.getSource('full') as GeoJSONSource).setData(fullCollection(nodes, ids))
    ;(map.getSource('drawn') as GeoJSONSource).setData(drawnCollection(nodes, ids, t))
    ;(map.getSource('dots') as GeoJSONSource).setData(sightings)
    for (const tr of tracks) {
      map.addLayer(
        {
          id: `full-${tr.id}`,
          type: 'line',
          source: 'full',
          filter: ['==', ['get', 'pod'], tr.id],
          layout: { visibility: vis(on(tr.id)) },
          paint: { 'line-color': tr.color, 'line-opacity': 0.35, 'line-width': 1.5, 'line-dasharray': [2, 3] },
        },
        'dots',
      )
      // a dasharray can't be data-driven, so inferred runs get their own layer
      map.addLayer({
        id: `drawn-${tr.id}`,
        type: 'line',
        source: 'drawn',
        filter: ['all', ['==', ['get', 'pod'], tr.id], ['==', ['get', 'inferred'], false]],
        layout: { 'line-cap': 'round', 'line-join': 'round', visibility: vis(on(tr.id)) },
        paint: { 'line-color': tr.color, 'line-width': 4 },
      })
      map.addLayer({
        id: `drawn-${tr.id}-inferred`,
        type: 'line',
        source: 'drawn',
        filter: ['all', ['==', ['get', 'pod'], tr.id], ['==', ['get', 'inferred'], true]],
        layout: { 'line-join': 'round', visibility: vis(on(tr.id)) },
        paint: { 'line-color': tr.color, 'line-width': 2, 'line-dasharray': [2, 2] },
      })
      layerIds.current.push(...trackLayers(tr.id))
    }
    map.setFilter('glow', idIn(shownIds))
    map.setPaintProperty('glow', 'line-color', trackColor(tracks))
    map.setFilter('dots', dotsFilter(t, shownIds))

    const markers = markersRef.current
    for (const m of markers.values()) m.remove()
    markers.clear()
    const MarkerCls = MarkerRef.current
    if (MarkerCls)
      for (const tr of tracks) {
        const at = headAt(nodes[tr.id] ?? [], t)
        if (!at) continue
        const el = orcaEl(tr.color)
        el.hidden = !on(tr.id)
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
        const c = cameraOn(frameRef.current(store.get()), { w: window.innerWidth }, true) // jump, as in the preview
        map.fitBounds(c.bounds, { padding: c.padding, duration: c.duration })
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
      const start = cameraOn(frameRef.current(t0), { w: window.innerWidth }, true)
      const base = data.current.theme
      if (attribRef.current) attribRef.current.innerHTML = base.attribution // our own fixed strings
      map = new maplibregl.Map({
        container: containerRef.current,
        // Drag to pan; the wheel keeps scrolling the story. On touch, one finger scrolls the
        // story and two fingers move the map. The camera re-fits when the season changes.
        dragRotate: false,
        pitchWithRotate: false,
        touchPitch: false,
        scrollZoom: false,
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
        bounds: start.bounds,
        fitBoundsOptions: { padding: start.padding },
      })
      mapRef.current = map
      shownTheme.current = base.id
      if (viewRef)
        viewRef.current = () => {
          const c = map!.getCenter()
          return { center: [c.lng, c.lat], zoom: map!.getZoom() }
        }
      map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right')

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
          ;(map.getSource('drawn') as GeoJSONSource).setData(drawnCollection(nodes, ids, t))
          map.setFilter('dots', dotsFilter(t, ids.filter((id) => !hidden.includes(id))))
        }
        // each month flies to where the shown source was that month
        const m = monthAt(t)
        if (m !== month) {
          month = m
          const c = cameraOn(frameRef.current(t), { w: window.innerWidth }, prefersReducedMotion())
          map.fitBounds(c.bounds, { padding: c.padding, duration: c.duration, maxZoom: 10, essential: true })
        }
      }

      map.on('load', () => {
        if (!map) return
        const empty = { type: 'FeatureCollection' as const, features: [] }
        map.addSource('full', { type: 'geojson', data: empty })
        map.addSource('drawn', { type: 'geojson', data: empty })
        map.addSource('dots', { type: 'geojson', data: empty })
        // shared layers; each source's own line layers go in around them (applySource)
        map.addLayer({
          id: 'dots',
          type: 'circle',
          source: 'dots',
          layout: { visibility: vis(data.current.dotsOn) },
          paint: {
            'circle-radius': 4,
            'circle-color': ['match', ['get', 's'], 0, SEASONS[0].color, 1, SEASONS[1].color, 2, SEASONS[2].color, SEASONS[3].color],
            'circle-opacity': 0.55,
            'circle-stroke-color': '#0a0807',
            'circle-stroke-width': 1,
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
      mapRef.current = null
      if (viewRef) viewRef.current = null
      map?.remove()
      map = null
    }
  }, [store]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const map = mapRef.current
    if (map && loadedRef.current) map.setLayoutProperty('dots', 'visibility', vis(dotsOn))
  }, [dotsOn])

  // a new source, a colour change or a legend toggle: rebuild the track layers and markers
  useEffect(() => {
    const map = mapRef.current
    if (map && loadedRef.current) applySource.current(map)
  }, [tracks, nodes, sightings, hidden])

  // a new source: fly to where it was in the current month
  useEffect(() => {
    const map = mapRef.current
    if (!map || !loadedRef.current) return
    const c = cameraOn(frameRef.current(store.get()), { w: window.innerWidth }, prefersReducedMotion())
    map.fitBounds(c.bounds, { padding: c.padding, duration: c.duration, maxZoom: 10, essential: true })
  }, [nodes, sightings, store])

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
