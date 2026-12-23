'use client'
import 'maplibre-gl/dist/maplibre-gl.css'
import { useEffect, useRef } from 'react'
import type { View } from '@/lib/densityGrid'
import type { SourceData } from '@/lib/geo'
import type { MapTheme } from '@/lib/mapTheme'
import type { Style } from '@/lib/presentation'
import { DEFAULT_STYLE_COLORS, type StyleColors } from '@/lib/styleColors'
import type { PathNode } from '@/lib/year'
import { yearStore as defaultStore, type YearStore } from '@/lib/yearStore'
import type { PickedSighting } from './SightingCard'
import type { MapTrack } from './mapLayers'
import { useLatest } from './useLatest'
import { useMapDrawing } from './useMapDrawing'
import { useMapFraming } from './useMapFraming'
import { useMapInstance, type MapView } from './useMapInstance'
import { usePickMarker } from './usePickMarker'
import { usePinchZoom } from './usePinchZoom'

export type { MapTrack } from './mapLayers'
export type { MapView } from './useMapInstance'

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
  /** a backdrop: it follows the year, with no gestures, controls or picking, so the page can scroll */
  still?: boolean
  store?: YearStore
}

const NONE: string[] = []
const DEFAULT_STYLES: Style[] = ['path', 'dots']

/** The map behind the story: the shown source drawn as paths, a heat map and dots, following the year. */
export function FinMap({ tracks, nodes, sightings, hidden = NONE, theme, styles = DEFAULT_STYLES, focus = null, onView, live = false, colors = DEFAULT_STYLE_COLORS, viewRef, picked = null, onPick, still = false, store = defaultStore }: FinMapProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const attribRef = useRef<HTMLDivElement>(null)
  const data = useLatest({ tracks, nodes, sightings, hidden, theme, styles, onView, live, colors, onPick })
  const draw = useMapDrawing(data, store, attribRef)
  const { mapRef, loadedRef } = useMapInstance({ containerRef, attribRef, data, draw, store, viewRef, still })
  usePinchZoom(mapRef, !still)
  useMapFraming({ mapRef, loadedRef, data, store, source: [nodes, sightings], focus })
  usePickMarker(mapRef, draw.markerClsRef, picked)

  // a style toggled, or a new source colour
  useEffect(() => {
    const map = mapRef.current
    if (!map || !loadedRef.current) return
    draw.styles(map)
    draw.cells(map, store.get(), true)
  }, [styles, colors, store, draw, mapRef, loadedRef])

  // a new source, a colour change or a legend toggle: rebuild the track layers and markers
  useEffect(() => {
    const map = mapRef.current
    if (map && loadedRef.current) draw.source(map)
  }, [tracks, nodes, sightings, hidden, draw, mapRef, loadedRef])

  // a new theme: swap the base tiles under the data (once loaded; the load handler catches up)
  useEffect(() => {
    const map = mapRef.current
    if (map && loadedRef.current) draw.theme(map)
  }, [theme, draw, mapRef, loadedRef])

  return (
    <>
      <div ref={containerRef} className="map" aria-hidden="true" />
      <div ref={attribRef} className="attrib" />
    </>
  )
}
