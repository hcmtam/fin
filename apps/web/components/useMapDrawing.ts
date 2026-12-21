import type { Map as MLMap, Marker } from 'maplibre-gl'
import { useMemo, useRef, type RefObject } from 'react'
import type { MapTheme } from '@/lib/mapTheme'
import type { YearStore } from '@/lib/yearStore'
import { applyStyles, cellsDrawer, moveMarkers, placeMarkers, setTime, setTracks, swapBase, type DrawState } from './mapLayers'

export type MapDrawing = ReturnType<typeof useMapDrawing>

/**
 * Stable drawing calls for FinMap's map, each reading the latest props from `state`: the source
 * (track layers, data, heat grid, markers), the styles, the year position and the base map.
 */
export function useMapDrawing(state: RefObject<DrawState & { theme: MapTheme }>, store: YearStore, attribRef: RefObject<HTMLDivElement | null>) {
  const markers = useRef(new Map<string, Marker>())
  /** maplibre's Marker class, set once maplibre has loaded */
  const markerClsRef = useRef<typeof Marker | null>(null)
  const layerIds = useRef<string[]>([])
  /** the theme whose tiles are on the map */
  const shownThemeRef = useRef<string | null>(null)
  const drawCells = useRef(cellsDrawer())
  return useMemo(() => {
    const cells = (map: MLMap, t: number, force = false) => drawCells.current(map, state.current, t, force)
    const styles = (map: MLMap) => applyStyles(map, state.current, markers.current)
    return {
      markers,
      markerClsRef,
      shownThemeRef,
      cells,
      styles,
      /** puts the current source on the map: data, one set of line layers per track, and markers */
      source(map: MLMap) {
        const t = store.get()
        layerIds.current = setTracks(map, state.current, t, layerIds.current)
        cells(map, t, true)
        styles(map)
        if (markerClsRef.current) placeMarkers(map, markerClsRef.current, markers.current, state.current, t)
      },
      /** the orcas, the path so far, the season's dots and its heat grid at t */
      time(map: MLMap, t: number, loaded: boolean) {
        moveMarkers(markers.current, state.current, t)
        if (!loaded) return
        setTime(map, state.current, t)
        cells(map, t)
      },
      /** swaps the base tiles to the current theme, if it isn't already showing */
      theme(map: MLMap) {
        const t = state.current.theme
        if (shownThemeRef.current === t.id) return
        swapBase(map, t)
        shownThemeRef.current = t.id
        if (attribRef.current) attribRef.current.innerHTML = t.attribution
      },
    }
  }, [state, store, attribRef])
}
