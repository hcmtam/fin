import type { Map as MLMap } from 'maplibre-gl'
import { useEffect, type RefObject } from 'react'
import { gesturePinchZoom, isPinch, wheelPinchZoom } from '@/lib/pinch'

/**
 * A trackpad pinch zooms the map wherever it lands (story cards, ruler, legend), never the page, so
 * the controls keep their size. Listens from mount, before the map loads, so the page never zooms.
 * Off, the page zooms as usual.
 */
export function usePinchZoom(mapRef: RefObject<MLMap | null>, on = true) {
  useEffect(() => {
    if (!on) return
    const zoomAt = (zoom: number, x: number, y: number) => {
      const map = mapRef.current
      if (!map) return
      const r = map.getContainer().getBoundingClientRect()
      map.easeTo({ zoom, duration: 0, around: map.unproject([x - r.left, y - r.top]) })
    }
    const onWheel = (e: WheelEvent) => {
      if (!isPinch(e)) return
      e.preventDefault()
      const map = mapRef.current
      if (map?.getContainer().contains(e.target as Node)) return // over the map, its own scroll zoom handles it
      if (map) zoomAt(wheelPinchZoom(map.getZoom(), e), e.clientX, e.clientY)
    }
    // Safari sends gesture events instead of ctrl-wheel
    type Gesture = Event & { scale: number; clientX: number; clientY: number }
    let gestureStart = 0
    const onGestureStart = (e: Event) => {
      e.preventDefault()
      gestureStart = mapRef.current?.getZoom() ?? 0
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
    return () => {
      window.removeEventListener('wheel', onWheel)
      window.removeEventListener('gesturestart', onGestureStart)
      window.removeEventListener('gesturechange', onGestureChange)
      window.removeEventListener('gestureend', block)
    }
  }, [mapRef, on])
}
