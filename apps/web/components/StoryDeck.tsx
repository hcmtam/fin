'use client'
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import type { Story } from '@/lib/story'
import { SEASONS, loopDelta, seasonOf, wrapT } from '@/lib/year'
import { yearStore as defaultStore, type YearStore } from '@/lib/yearStore'

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const GAP = 10 // px between a card and the peeking ones
const LOCK = 320 // ms after a wheel step before the next, so one flick is one card
const MOVING = 700 // ms the neighbours stay in view after a step

const paragraphs = (body: string) =>
  body
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean)

type Item = { key: string; t: number; month: number | null; color: string; body: ReactNode }

/** The intro, then one card per chapter; each card sits at a point in the year. */
function itemsOf(story: Story, badge: string): Item[] {
  const intro: Item = {
    key: 'intro',
    t: 0,
    month: null,
    color: '#fff',
    body: (
      <>
        <div className="kick">
          <i />
          Southern Resident killer whales
        </div>
        <h1>{story.title}</h1>
        {paragraphs(story.intro).map((p, i) => (
          <p key={i}>{p}</p>
        ))}
        <div className="hint" aria-hidden="true">
          Scroll ↓
        </div>
      </>
    ),
  }
  return [
    intro,
    ...story.chapters.map((c): Item => {
      const s = SEASONS[seasonOf(c.month)]
      return {
        key: `m${c.month}`,
        t: c.month + 0.5,
        month: c.month,
        color: s.color,
        body: (
          <>
            <div className="kick">
              <i />
              {`${s.name} · ${MONTHS[c.month]}`}
            </div>
            <h2>{c.heading}</h2>
            {paragraphs(c.body).map((p, i) => (
              <p key={i}>{p}</p>
            ))}
            {badge && <div className="src">{badge}</div>}
          </>
        ),
      }
    }),
  ]
}

/** The chapter covering month m: the last one starting on or before it, round the loop. */
export function chapterIndex(items: { month: number | null }[], m: number): number {
  let best = -1
  let bestGap = 13
  for (const [i, it] of items.entries()) {
    if (it.month === null) continue
    const gap = (((m - it.month) % 12) + 12) % 12
    if (gap < bestGap) {
      best = i
      bestGap = gap
    }
  }
  return best
}

export type StoryDeckProps = {
  story: Story
  /** card footer naming the shown source's data ('' for none) */
  badge: string
  onSeek: (t: number) => void
  /** bump to go back to the intro */
  home?: number
  store?: YearStore
}

/**
 * The story as a looping wheel of cards in the bottom-right corner. The current card is whole; the
 * previous and next peek in above and below. Stepping moves the year to the card's month, and
 * moving the year (ruler, play) brings up the chapter for that month.
 */
export function StoryDeck({ story, badge, onSeek, home = 0, store = defaultStore }: StoryDeckProps) {
  const items = itemsOf(story, badge)
  const n = items.length
  const [idx, setIdx] = useState(0)
  const deckRef = useRef<HTMLElement>(null)
  const cardRefs = useRef<(HTMLElement | null)[]>([])
  const own = useRef<{ t: number; until: number } | null>(null) // a seek this deck started
  const idxRef = useRef(idx)
  const live = useRef({ items, onSeek })
  useEffect(() => {
    idxRef.current = idx
    live.current = { items, onSeek }
  })

  const go = (dir: number) => {
    const next = (((idxRef.current + dir) % n) + n) % n
    const t = live.current.items[next]!.t
    own.current = { t, until: performance.now() + 2000 }
    idxRef.current = next
    setIdx(next)
    live.current.onSeek(t)
  }
  const goRef = useRef(go)
  useEffect(() => {
    goRef.current = go
  })

  // the year moved by something else: show its chapter (the intro stays while still in Jan)
  useEffect(
    () =>
      store.subscribe((t) => {
        const o = own.current
        if (o) {
          // only the seek's own end value counts as arrived: an eased tween creeps up on it
          if (Math.abs(loopDelta(t, o.t)) < 1e-9 || performance.now() > o.until) own.current = null
          return
        }
        const its = live.current.items
        const m = Math.floor(wrapT(t)) % 12
        if (its[idxRef.current]?.month === null && m === 0) return
        const i = chapterIndex(its, m)
        if (i >= 0 && i !== idxRef.current) {
          idxRef.current = i
          setIdx(i)
        }
      }),
    [store],
  )

  // back to the intro (the brand button): switch now, then move the year
  const [seenHome, setSeenHome] = useState(home)
  if (home !== seenHome) {
    setSeenHome(home)
    setIdx(0)
  }
  useEffect(() => {
    if (home === 0) return
    own.current = { t: 0, until: performance.now() + 2000 }
    idxRef.current = 0
    live.current.onSeek(0)
  }, [home])

  // Lay the cards out round the current one: it sits on the bottom edge, just above the ruler, with
  // the previous card above it and the next one below, out of view. The neighbours show only while
  // the deck is moving (data-moving), then fade.
  const placed = useRef(false)
  useLayoutEffect(() => {
    const deck = deckRef.current
    if (!deck) return
    let still: ReturnType<typeof setTimeout> | undefined
    if (placed.current) {
      deck.dataset.moving = '1'
      still = setTimeout(() => delete deck.dataset.moving, MOVING)
    }
    placed.current = true
    const place = () => {
      const H = deck.clientHeight
      const h = (i: number) => cardRefs.current[i]?.offsetHeight ?? 0
      const prev = (idx - 1 + n) % n
      const next = (idx + 1) % n
      const top = Math.max(0, H - h(idx))
      for (let i = 0; i < n; i++) {
        const el = cardRefs.current[i]
        if (!el) continue
        let y: number
        let cls: string
        if (i === idx) [y, cls] = [top, 'cur']
        else if (i === prev) [y, cls] = [top - GAP - h(i), 'prev']
        else if (i === next) [y, cls] = [H + GAP, 'next']
        else {
          // out of view, on the side it will come in from
          const d = (((i - idx) % n) + n) % n
          ;[y, cls] = [d <= n / 2 ? H + GAP : -h(i) - GAP, 'away']
        }
        el.style.transform = `translateY(${Math.round(y)}px)`
        el.dataset.pos = cls
      }
    }
    place()
    const ro = new ResizeObserver(place)
    ro.observe(deck)
    for (const el of cardRefs.current) if (el) ro.observe(el)
    return () => {
      ro.disconnect()
      clearTimeout(still)
    }
  }, [idx, n, badge])

  useEffect(() => {
    const deck = deckRef.current!
    let acc = 0
    let lockedUntil = 0
    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey) return // a pinch zooms the map
      // let a long card scroll its own text first
      const cur = (e.target as HTMLElement).closest<HTMLElement>('[data-pos="cur"]')
      if (cur && cur.scrollHeight > cur.clientHeight + 1) {
        const atTop = cur.scrollTop <= 0
        const atEnd = cur.scrollTop + cur.clientHeight >= cur.scrollHeight - 1
        if ((e.deltaY < 0 && !atTop) || (e.deltaY > 0 && !atEnd)) return
      }
      e.preventDefault()
      const now = performance.now()
      if (now < lockedUntil) return
      acc += e.deltaMode === 1 ? e.deltaY * 40 : e.deltaY
      if (Math.abs(acc) >= 30) {
        goRef.current(Math.sign(acc))
        acc = 0
        lockedUntil = now + LOCK
      }
    }
    // a vertical swipe or mouse drag of 40px steps one card
    let start: { y: number; id: number } | null = null
    const onDown = (e: PointerEvent) => {
      start = { y: e.clientY, id: e.pointerId }
    }
    const onUp = (e: PointerEvent) => {
      if (!start || e.pointerId !== start.id) return
      const dy = e.clientY - start.y
      start = null
      if (Math.abs(dy) >= 40) {
        goRef.current(dy < 0 ? 1 : -1)
      }
    }
    deck.addEventListener('wheel', onWheel, { passive: false })
    deck.addEventListener('pointerdown', onDown)
    window.addEventListener('pointerup', onUp)
    return () => {
      deck.removeEventListener('wheel', onWheel)
      deck.removeEventListener('pointerdown', onDown)
      window.removeEventListener('pointerup', onUp)
    }
  }, [])

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown' || e.key === 'PageDown') {
      e.preventDefault()
      go(1)
    } else if (e.key === 'ArrowUp' || e.key === 'PageUp') {
      e.preventDefault()
      go(-1)
    }
  }
  return (
    <aside
      ref={deckRef}
      className="deck"
      tabIndex={0}
      aria-roledescription="carousel"
      aria-label="Story"
      onKeyDown={onKeyDown}
    >
      {items.map((it, i) => (
        <article
          key={it.key}
          ref={(el) => {
            cardRefs.current[i] = el
          }}
          className={`card${it.month === null ? ' intro' : ''}`}
          aria-hidden={i === idx ? undefined : true}
          style={{ '--c': it.color } as CSSProperties}
        >
          {it.body}
        </article>
      ))}
    </aside>
  )
}
