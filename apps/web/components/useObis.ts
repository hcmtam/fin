'use client'
import { useEffect, useRef, useState } from 'react'
import type { View } from '@/lib/densityGrid'
import { toSightings, widenYears, type ObisRecord, type ObisResult, type Years } from '@/lib/obis'
import type { TileIndex } from '@/lib/obisTileFiles'
import { ancestors, evict, fetchStaticTile, fetchTile, loadIndex, pool, recordsInView, tileKey, tilesFor, type Tile } from '@/lib/obisTiles'

/** taken: when the pre-built tiles were made, null when read live from OBIS, undefined until known. */
export type ObisState = { status: 'idle' | 'loading' | 'ready' | 'error'; result: ObisResult | null; taken?: string | null }

const PAUSE = 400 // ms the map must rest before asking OBIS
const KEEP_RECORDS = 60000 // records held; the whole OBIS orca set is about 39k
const PARALLEL = 6 // requests at once (browsers allow about 6 per host)
const BASE = process.env.NEXT_PUBLIC_BASE_PATH ?? '' // the site's path: /fin on GitHub Pages

/**
 * The OBIS records in the map's view while `active`, fetched by fixed tiles (lib/obisTiles). Each
 * tile is asked for once, in full, and held; the view is cut from the tiles held. So a pan or zoom
 * inside ground already seen sends no request, and moving on asks only for the new tiles. A tile
 * whose parent is held is not asked for: the parent already has its records.
 * Tiles come from the pre-built files the site ships (scripts/obis-tiles.ts), shared by every
 * visitor; when those were not built (local dev), from OBIS itself.
 */
export function useObis(active: boolean, view: View | null): ObisState {
  const [state, setState] = useState<ObisState>({ status: 'idle', result: null })
  const cache = useRef(new Map<string, ObisRecord[]>())
  const index = useRef<Promise<TileIndex | null> | null>(null)
  // the years reported: the whole set's (from the index) widened by every view's, never narrowed, so
  // the ruler and year filter don't change as the map moves (a view's own records may span fewer years)
  const span = useRef<Years | null>(null)
  const key = view ? view.map((v) => v.toFixed(4)).join(',') : ''

  useEffect(() => {
    if (!active || !view) return
    const c = cache.current
    // the coarsest held tile covering t: two tiles in view then share one list or cover apart, so
    // no record shows twice (pre-built rows have no OBIS id to tell repeats apart by)
    const held = (t: Tile) => [...ancestors(t).reverse(), t].find((a) => c.has(tileKey(a)))
    const tiles = tilesFor(view)
    const show = () => {
      const recs = recordsInView([...new Set(tiles.map((t) => c.get(tileKey(held(t)!)) ?? []))], view)
      const got = toSightings(recs)
      span.current = widenYears(span.current, got.years)
      setState((st) => ({ status: 'ready', result: { ...got, years: span.current, total: recs.length }, taken: st.taken }))
    }
    const missing = tiles.filter((t) => !held(t))
    if (!missing.length) return show()

    const ctl = new AbortController()
    const timer = setTimeout(() => {
      setState((s) => ({ ...s, status: 'loading' }))
      // a failed load (not a 404) leaves this view on live OBIS and is tried again on the next one
      index.current ??= loadIndex(BASE).catch(() => {
        index.current = null
        return null
      })
      index.current
        .then((ix) => {
          span.current = widenYears(span.current, ix?.years ?? null)
          setState((st) => ({ ...st, taken: ix ? ix.taken : null }))
          return ix
        })
        .then((ix) =>
          pool(missing, PARALLEL, async (t) => {
            const r = ix ? await fetchStaticTile(t, BASE, ix, fetch, ctl.signal) : await fetchTile(t, { signal: ctl.signal })
            c.set(tileKey(t), r.records)
          }),
        )
        .then(() => {
          // bounded: drop the oldest tiles first, never one this view is drawn from
          evict(c, KEEP_RECORDS, new Set(tiles.map((t) => held(t)).filter((t) => t !== undefined).map(tileKey)))
          show()
        })
        .catch(() => {
          if (!ctl.signal.aborted) setState((s) => ({ ...s, status: 'error' }))
        })
    }, PAUSE)
    return () => {
      clearTimeout(timer)
      ctl.abort()
    }
  }, [active, key]) // eslint-disable-line react-hooks/exhaustive-deps

  return state
}
