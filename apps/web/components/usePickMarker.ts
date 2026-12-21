import type { Map as MLMap, Marker } from 'maplibre-gl'
import { useEffect, useRef, type RefObject } from 'react'
import type { PickedSighting } from './SightingCard'
import { pickEl } from './mapLayers'

/** Marks the picked sighting on the map (the marker class arrives with the map, before any click can). */
export function usePickMarker(mapRef: RefObject<MLMap | null>, MarkerCls: RefObject<typeof Marker | null>, picked: PickedSighting | null) {
  const pick = useRef<Marker | null>(null)
  useEffect(() => {
    const map = mapRef.current
    if (!picked) {
      pick.current?.remove()
      return
    }
    if (!map || !MarkerCls.current) return
    pick.current ??= new MarkerCls.current({ element: pickEl() })
    pick.current.setLngLat(picked.at).addTo(map)
  }, [picked, mapRef, MarkerCls])
  useEffect(
    () => () => {
      pick.current?.remove()
      pick.current = null
    },
    [],
  )
}
