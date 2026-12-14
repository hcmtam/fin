'use client'
import { useEffect, useRef, type RefObject } from 'react'
import { wrapT } from '@/lib/year'
import type { YearStore } from '@/lib/yearStore'

export type Seek = (t: number, opts?: { instant?: boolean }) => void

/** where the needle rests for a month: on its label, mid-month (as a tick click or arrow key puts it) */
export const labelOf = (t: number) => (Math.floor(wrapT(t)) % 12) + 0.5
const SETTLE = 160 // ms without a wheel event before the needle glides onto the month's label

/** a month's width on the ruler, as the CSS draws it: how far a scroll goes to move a month */
export const rulerMonthPx = () => (typeof window !== 'undefined' && window.innerWidth <= 720 ? 96 : 140)

/**
 * Scrolling over el moves the year like a drag: down or right is later. Once the wheel stops, the
 * needle glides onto the label of the month it is in. pxPerMonth is how far one scroll goes to
 * move a month: the ruler's month width, on the ruler and on the graph alike, so both scroll at
 * the same speed.
 * A pinch (ctrl + wheel) is left alone. Without onSeek nothing is listened to, so the page scrolls.
 */
export function useWheelSeek(el: RefObject<Element | null>, store: YearStore, onSeek: Seek | undefined, pxPerMonth: () => number) {
  const seek = useRef(onSeek)
  const on = onSeek !== undefined
  const perMonth = useRef(pxPerMonth)
  useEffect(() => {
    seek.current = onSeek
    perMonth.current = pxPerMonth
  })
  useEffect(() => {
    const node = el.current
    if (!node || !on) return
    let idle: ReturnType<typeof setTimeout> | undefined
    const onWheel = (e: Event) => {
      const w = e as WheelEvent
      if (w.ctrlKey) return
      w.preventDefault()
      const d = Math.abs(w.deltaX) > Math.abs(w.deltaY) ? w.deltaX : w.deltaY
      const px = w.deltaMode === 1 ? d * 40 : d
      seek.current?.(wrapT(store.get() + px / perMonth.current()), { instant: true })
      // settle only where this scroll left the year: if anything else has moved it since (a click
      // on a tick, a month on the graph or a story card), that move wins
      const left = store.get()
      clearTimeout(idle)
      idle = setTimeout(() => {
        if (store.get() === left) seek.current?.(labelOf(left))
      }, SETTLE)
    }
    node.addEventListener('wheel', onWheel, { passive: false })
    return () => {
      node.removeEventListener('wheel', onWheel)
      clearTimeout(idle)
    }
  }, [el, store, on])
}
