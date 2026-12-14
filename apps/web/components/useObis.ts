'use client'
import { useEffect, useRef, useState } from 'react'
import type { View } from '@/lib/densityGrid'
import { fetchObis, viewWkt, type ObisResult } from '@/lib/obis'

export type ObisState = { status: 'idle' | 'loading' | 'ready' | 'error'; result: ObisResult | null }

const PAUSE = 400 // ms the map must rest before asking OBIS
const KEEP = 30 // views remembered, so going back is instant

/** The OBIS records in the map's view while `active`; asks again (debounced) when the view moves. */
export function useObis(active: boolean, view: View | null): ObisState {
  const [state, setState] = useState<ObisState>({ status: 'idle', result: null })
  const cache = useRef(new Map<string, ObisResult>())
  const key = view ? viewWkt(view) : ''

  useEffect(() => {
    if (!active || !view) return
    const hit = cache.current.get(key)
    if (hit) {
      setState({ status: 'ready', result: hit })
      return
    }
    const ctl = new AbortController()
    const timer = setTimeout(() => {
      setState((s) => ({ status: 'loading', result: s.result }))
      fetchObis(view, { signal: ctl.signal })
        .then((result) => {
          const c = cache.current
          c.set(key, result)
          if (c.size > KEEP) c.delete(c.keys().next().value!)
          setState({ status: 'ready', result })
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
