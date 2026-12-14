import { wrapT } from '@/lib/year'

export type YearStore = {
  get(): number
  set(t: number): void
  subscribe(fn: (t: number) => void): () => void
}

/** The year position; it loops, so setting 12.5 lands in mid-January. */
export function createYearStore(initial = 0): YearStore {
  let t = wrapT(initial)
  const subs = new Set<(t: number) => void>()
  return {
    get: () => t,
    set(next) {
      const c = wrapT(next)
      if (c === t) return
      t = c
      subs.forEach((fn) => fn(t))
    },
    subscribe(fn) {
      subs.add(fn)
      return () => {
        subs.delete(fn)
      }
    },
  }
}

/** Where the story opens and the intro sits: mid-January, the needle on the Jan label (a month's
 *  label is at month + 0.5, as a tick click or arrow key puts it). */
export const START_T = 0.5

export const yearStore: YearStore = createYearStore(START_T)
