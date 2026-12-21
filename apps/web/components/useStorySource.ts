import { useCallback, useMemo, useState } from 'react'
import type { View } from '@/lib/densityGrid'
import type { SourceData, StoryGeo } from '@/lib/geo'
import { useObis } from './useObis'

const EMPTY: SourceData['sightings'] = { type: 'FeatureCollection', features: [] }

/**
 * The subscription on the map and its data. Only the sources this build offers (geo.list); it opens
 * on GBIF (real sightings) when offered. A live source (OBIS) loads the records in the map's view as it moves.
 */
export function useStorySource(geo: StoryGeo) {
  const offered = geo.list
  const [first] = useState(() => Math.max(0, offered.findIndex((s) => s.id === 'gbif')))
  const [shown, setShown] = useState(first)
  const info = offered[shown]!
  const live = info.live === true
  const [view, setView] = useState<View | null>(null)
  const obis = useObis(live, view)
  const liveData = useMemo<SourceData>(
    () => ({ connected: true, nodes: {}, sightings: obis.result?.sightings ?? EMPTY, counts: [], years: obis.result?.years ?? null }),
    [obis.result],
  )
  const data = live ? liveData : geo.sources[info.id]!
  const pickerSources = useMemo(() => offered.map((s) => ({ id: s.id, name: s.name, color: s.color, connected: true })), [offered])
  const show = useCallback((i: number) => setShown(i), [])
  return { first, info, live, data, obis, onView: setView, pickerSources, show }
}
