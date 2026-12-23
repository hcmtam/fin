import { gsap } from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { useEffect, type RefObject } from 'react'
import { FIRST_T, LAST_T } from '@/lib/seasonsScroll'
import type { YearStore } from '@/lib/yearStore'

/**
 * Scrolling through the track moves the year from mid-January to mid-December, and back. Off
 * (reduced motion), the year rests at its end, so everything it draws is complete.
 */
export function useScrollYear(trackRef: RefObject<HTMLElement | null>, store: YearStore, on: boolean) {
  useEffect(() => {
    if (!on) {
      store.set(LAST_T)
      return
    }
    gsap.registerPlugin(ScrollTrigger)
    const at = { t: FIRST_T }
    store.set(FIRST_T)
    const tween = gsap.to(at, {
      t: LAST_T,
      ease: 'none',
      onUpdate: () => store.set(at.t),
      scrollTrigger: { trigger: trackRef.current, start: 'top top', end: 'bottom bottom', scrub: 0.4 },
    })
    return () => {
      tween.scrollTrigger?.kill()
      tween.kill()
    }
  }, [trackRef, store, on])
}
