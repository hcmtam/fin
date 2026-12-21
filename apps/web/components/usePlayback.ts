import { gsap } from 'gsap'
import { useCallback, useEffect, useRef, useState } from 'react'
import { prefersReducedMotion } from '@/lib/camera'
import { loopDelta, seasonOf, wrapT } from '@/lib/year'
import { SEASON_MID, stepIndex, type Step } from '@/lib/yearSteps'
import { yearStore } from '@/lib/yearStore'

type Seek = { instant?: boolean }

/**
 * Moving through the year: seek (a short tween the short way round the loop), steps year by year,
 * and Play. Play runs the year round and round, two seconds a month, until stopped; year by year it
 * steps a season every two seconds from the first picked year's Spring to the last one's Winter, then
 * stops. Any wheel or touch input, or new picked years, stops it.
 */
export function usePlayback(opts: { steps: Step[]; stepAt: number; setStep: (i: number) => void; yearMode: boolean; pickedKey: string }) {
  const { steps, stepAt, setStep, yearMode, pickedKey } = opts
  const [playing, setPlaying] = useState(false)
  const tween = useRef<gsap.core.Tween | null>(null)
  const seekTween = useRef<gsap.core.Tween | null>(null)
  const playTimer = useRef<ReturnType<typeof setInterval> | null>(null)
  const isPlaying = () => tween.current !== null || playTimer.current !== null

  const stop = useCallback(() => {
    tween.current?.kill()
    tween.current = null
    if (playTimer.current) clearInterval(playTimer.current)
    playTimer.current = null
    setPlaying(false)
  }, [])
  const stopIfPlaying = () => {
    if (isPlaying()) stop()
  }

  /** Move the year to t the short way round the loop (Dec -> Jan goes forward one month). */
  const seek = useCallback((t: number, o: Seek = {}) => {
    seekTween.current?.kill()
    seekTween.current = null
    const from = yearStore.get()
    const d = loopDelta(from, t)
    if (o.instant || prefersReducedMotion() || Math.abs(d) < 1e-6) {
      yearStore.set(wrapT(t))
      return
    }
    const v = { v: from }
    seekTween.current = gsap.to(v, {
      v: from + d,
      duration: Math.min(1.2, 0.35 + 0.12 * Math.abs(d)),
      ease: 'power2.out',
      onUpdate: () => yearStore.set(wrapT(v.v)),
      onComplete: () => {
        seekTween.current = null
      },
    })
  }, [])

  /** Year by year: put the ruler on step i and the year position in that season. */
  const goStep = (i: number, o?: Seek) => {
    const s = steps[i]
    if (!s) return
    setStep(i)
    seek(SEASON_MID[s.season], o)
  }

  const onPlay = () => {
    if (isPlaying()) return stop()
    seekTween.current?.kill()
    if (yearMode) {
      let i = stepAt >= steps.length - 1 ? 0 : stepAt
      goStep(i)
      setPlaying(true)
      playTimer.current = setInterval(() => {
        i++
        if (i >= steps.length) return stop()
        goStep(i)
      }, 2000)
      return
    }
    const start = yearStore.get()
    const v = { v: start }
    setPlaying(true)
    tween.current = gsap.to(v, { v: start + 12, duration: 24, ease: 'none', repeat: -1, onUpdate: () => yearStore.set(wrapT(v.v)) })
  }

  /** A story card, tick or graph asks for t; year by year, a card's season moves the ruler within the year it is on. */
  const onSeek = (t: number, o?: Seek) => {
    stopIfPlaying()
    if (yearMode) {
      const i = stepIndex(steps, steps[stepAt]!.year, seasonOf(t))
      if (i >= 0) setStep(i)
    }
    seek(t, o)
  }

  /** The year ruler asks for step i. */
  const onStep = (i: number) => {
    stopIfPlaying()
    goStep(i, { instant: true })
  }

  // any wheel or touch input hands control back to the reader
  useEffect(() => {
    const cancel = () => {
      if (tween.current || playTimer.current) stop()
    }
    window.addEventListener('wheel', cancel, { passive: true })
    window.addEventListener('touchstart', cancel, { passive: true })
    return () => {
      window.removeEventListener('wheel', cancel)
      window.removeEventListener('touchstart', cancel)
      tween.current?.kill()
      tween.current = null
      if (playTimer.current) clearInterval(playTimer.current)
    }
  }, [stop])

  // new picked years change the steps; a year-by-year Play stops rather than run on old ones
  useEffect(() => {
    if (playTimer.current) stop()
  }, [pickedKey, stop])

  return { playing, onPlay, onSeek, onStep, goStep, stopIfPlaying }
}

/** After a resize the ruler's tick width changes; re-emit t so the tape realigns. */
export function useRulerRealign() {
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined
    const onResize = () => {
      clearTimeout(timer)
      timer = setTimeout(() => {
        const t = yearStore.get()
        yearStore.set(t + 1e-6)
        yearStore.set(t)
      }, 150)
    }
    window.addEventListener('resize', onResize)
    return () => {
      clearTimeout(timer)
      window.removeEventListener('resize', onResize)
    }
  }, [])
}
