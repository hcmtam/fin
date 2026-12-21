import type { Map as MLMap } from 'maplibre-gl'
import { useEffect, type RefObject } from 'react'
import { MONTH_ZOOM, cameraOn, podBounds, prefersReducedMotion, type Bounds } from '@/lib/camera'
import { monthAt, monthCenter, monthFrame, monthSightings, type MonthData } from '@/lib/monthCamera'
import type { YearStore } from '@/lib/yearStore'

const fit = (map: MLMap, b: Bounds) => {
  const c = cameraOn(b, { w: window.innerWidth }, prefersReducedMotion())
  map.fitBounds(c.bounds, { padding: c.padding, duration: c.duration, maxZoom: 10, essential: true })
}

/**
 * Camera moves other than the month changes: a resize jumps back to the month's centre, a new source
 * fits its data this month (a live source's data follows the map instead), and a pod picked in the
 * legend fits that pod's data.
 */
export function useMapFraming(opts: {
  mapRef: RefObject<MLMap | null>
  loadedRef: RefObject<boolean>
  data: RefObject<MonthData & { live: boolean }>
  store: YearStore
  /** the source's data; a new one is re-framed */
  source: unknown[]
  focus: { id: string; n: number } | null
}) {
  const { mapRef, loadedRef, data, store, source, focus } = opts

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined
    const onResize = () => {
      clearTimeout(timer)
      timer = setTimeout(() => {
        const map = mapRef.current
        if (map) map.jumpTo({ center: monthCenter(data.current, store.get()), zoom: MONTH_ZOOM }) // jump, as in the preview
      }, 150)
    }
    window.addEventListener('resize', onResize)
    return () => {
      clearTimeout(timer)
      window.removeEventListener('resize', onResize)
    }
  }, [mapRef, data, store])

  useEffect(() => {
    const map = mapRef.current
    if (!map || !loadedRef.current || data.current.live) return
    fit(map, monthFrame(data.current, store.get()))
  }, [...source, store]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const map = mapRef.current
    if (!map || !focus) return
    const { nodes, sightings } = data.current
    const b = podBounds(monthAt(store.get()), focus.id, nodes, monthSightings(sightings))
    if (b) fit(map, b)
  }, [focus, store]) // eslint-disable-line react-hooks/exhaustive-deps
}
