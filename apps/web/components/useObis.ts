'use client'
import { useEffect, useRef, useState } from 'react'
import type { View } from '@/lib/densityGrid'
import { toSightings, type ObisRecord, type ObisResult } from '@/lib/obis'
import { ancestors, fetchTile, pool, recordsInView, tileKey, tilesFor, type Tile } from '@/lib/obisTiles'

export type ObisState = { status: 'idle' | 'loading' | 'ready' | 'error'; result: ObisResult | null }

const PAUSE = 400 // ms the map must rest before asking OBIS
const KEEP_RECORDS = 60000 // records held; the whole OBIS orca set is about 39k
const PARALLEL = 6 // requests at once (browsers allow about 6 per host)

/**
 * The OBIS records in the map's view while `active`, fetched by fixed tiles (lib/obisTiles). Each
 * tile is asked for once, in full, and held; the view is cut from the tiles held. So a pan or zoom
 * inside ground already seen sends no request, and moving on asks only for the new tiles. A tile
 * whose parent is held is not asked for: the parent already has its records.
 */
export function useObis(active: boolean, view: View | null): ObisState {
  const [state, setState] = useState<ObisState>({ status: 'idle', result: null })
  const cache = useRef(new Map<string, ObisRecord[]>())
  const key = view ? view.map((v) => v.toFixed(4)).join(',') : ''

  useEffect(() => {
    if (!active || !view) return
    const c = cache.current
    const held = (t: Tile) => [t, ...ancestors(t)].find((a) => c.has(tileKey(a)))
    const tiles = tilesFor(view)
    const show = () => {
      const recs = recordsInView(tiles.map((t) => c.get(tileKey(held(t)!)) ?? []), view)
      setState({ status: 'ready', result: { ...toSightings(recs), total: recs.length } })
    }
    const missing = tiles.filter((t) => !held(t))
    if (!missing.length) return show()

    const ctl = new AbortController()
    const timer = setTimeout(() => {
      setState((s) => ({ status: 'loading', result: s.result }))
      pool(missing, PARALLEL, async (t) => {
        const r = await fetchTile(t, { signal: ctl.signal })
        c.set(tileKey(t), r.records)
      })
        .then(() => {
          // bounded: drop the oldest tiles first (a Map keeps insertion order)
          let total = [...c.values()].reduce((n, l) => n + l.length, 0)
          for (const [k, l] of c) {
            if (total <= KEEP_RECORDS) break
            c.delete(k)
            total -= l.length
          }
          show()
        })
        .catch(() => {
          if (!ctl.signal.aborted) setState((s) => ({ status: 'error', result: s.result }))
        })
    }, PAUSE)
    return () => {
      clearTimeout(timer)
      ctl.abort()
    }
  }, [active, key]) // eslint-disable-line react-hooks/exhaustive-deps

  return state
}
