'use client'
import { useEffect, useRef, useState, type CSSProperties } from 'react'

/** A source the build offers (only sources with data, or live, reach the picker). */
export type PickerSource = { id: string; name: string; color: string }

export type SubscriptionPickerProps = {
  sources: PickerSource[]
  /** the source to show, POD_DELAY ms after the picker stops moving */
  onShow: (i: number) => void
  /** true while the picker is off the shown source (the legend fades) */
  onWaiting?: (waiting: boolean) => void
  delay?: number
  /** the source it starts on (index into sources) */
  initial?: number
}

const DUR = 150 // one-row step; the browser's smooth scroll felt slow

/**
 * A looping wheel of subscriptions. Collapsed it is one row; hover, click or a key opens it, and the
 * previous and next sources peek in above and below. The list is drawn three times and the scroll
 * kept in the middle copy, so it comes round past either end. Slot k sits at scrollTop k rows.
 */
export function SubscriptionPicker({ sources, onShow, onWaiting, delay = 300, initial = 0 }: SubscriptionPickerProps) {
  const N = sources.length
  const [active, setActiveState] = useState(initial)
  const start = useRef(initial) // only the first one counts; after that the picker leads
  const subsRef = useRef<HTMLElement>(null)
  const listRef = useRef<HTMLDivElement>(null)
  const cb = useRef({ onShow, onWaiting, delay })
  useEffect(() => {
    cb.current = { onShow, onWaiting, delay }
  })

  useEffect(() => {
    const subs = subsRef.current!
    const list = listRef.current!
    const wheel = subs.querySelector('.wheel') as HTMLElement
    const items = [...list.querySelectorAll<HTMLElement>('.item')]
    const ROW = () => items[0]!.offsetHeight || 40
    const slotNow = () => Math.round(list.scrollTop / ROW())
    const mod = (k: number) => ((k % N) + N) % N
    const isOpen = () => subs.classList.contains('open')

    let anim = 0
    let settle: ReturnType<typeof setTimeout> | undefined
    let showTimer: ReturnType<typeof setTimeout> | undefined
    let target: number | null = null // slot the keys are heading to, so fast presses add up
    let drag: { y: number; top: number; moved: boolean } | null = null
    let dragged = false
    let hover = false
    let wheelAcc = 0
    let act = start.current
    let shown = start.current

    const toSlot = (k: number, smooth = true) => {
      cancelAnimationFrame(anim)
      anim = 0
      const to = k * ROW()
      if (!smooth) {
        list.scrollTop = to
        return
      }
      const from = list.scrollTop
      const t0 = performance.now()
      list.style.scrollSnapType = 'none'
      const tick = (now: number) => {
        const f = Math.min(1, (now - t0) / DUR)
        list.scrollTop = from + (to - from) * (1 - Math.pow(1 - f, 3))
        if (f < 1) {
          anim = requestAnimationFrame(tick)
          return
        }
        anim = 0
        list.style.scrollSnapType = ''
        settleNow()
      }
      anim = requestAnimationFrame(tick)
    }
    // jump, unseen, to the same source in the middle copy
    const recentre = () => {
      const k = slotNow()
      const m = N + mod(k)
      if (m !== k || list.scrollTop !== m * ROW()) list.scrollTop = m * ROW()
    }

    // The legend and map follow only once the picker has settled: they wait as soon as the wheel
    // moves off the shown source, and come back `delay` ms after the last movement.
    const hide = () => {
      clearTimeout(showTimer)
      cb.current.onWaiting?.(true)
    }
    const showSoon = () => {
      clearTimeout(showTimer)
      showTimer = setTimeout(() => {
        if (shown !== act) {
          shown = act
          cb.current.onShow(act)
        }
        cb.current.onWaiting?.(false)
      }, cb.current.delay)
    }
    const setActive = (i: number) => {
      if (i === act) return
      act = i
      setActiveState(i)
      hide()
      showSoon()
    }

    // open: rows shrink and fade with distance from the active slot
    const paint = () => {
      const open = isOpen()
      for (const [k, el] of items.entries()) {
        const inner = el.firstElementChild as HTMLElement
        if (!open) {
          inner.style.transform = ''
          el.style.opacity = ''
          continue
        }
        const a = Math.min(Math.abs(k - list.scrollTop / ROW()), 2)
        inner.style.transform = `scale(${1 - a * 0.08})`
        el.style.opacity = String(1 - a * 0.4)
      }
    }

    // only a finished scroll the user makes picks a source
    const settleNow = () => {
      clearTimeout(settle)
      if (anim || drag || !isOpen()) return
      if (target !== null && Math.abs(list.scrollTop - target * ROW()) > 1) return // still heading there
      target = null
      recentre()
      setActive(mod(slotNow()))
      paint()
      if (shown !== act) showSoon() // restart the wait from the moment it settled
    }
    const hasScrollEnd = 'onscrollend' in window
    const onScroll = () => {
      paint()
      if (isOpen() && mod(slotNow()) !== shown) hide()
      clearTimeout(settle)
      if (!hasScrollEnd) settle = setTimeout(settleNow, 250)
    }

    const setOpen = (open: boolean) => {
      if (open === isOpen()) return
      if (!open) {
        // settle on where it was heading, or what's in the slot
        clearTimeout(settle)
        cancelAnimationFrame(anim)
        anim = 0
        list.style.scrollSnapType = ''
        setActive(mod(target ?? slotNow()))
        target = null
      }
      subs.classList.toggle('open', open)
      list.setAttribute('aria-expanded', String(open))
      toSlot(N + act, false)
      paint()
    }

    const step = (dir: number) => {
      let next = (target ?? slotNow()) + dir
      // keep heading inside the middle copy: shift target and view by one copy, unseen
      const shift = next < N ? N : next >= 2 * N ? -N : 0
      if (shift) {
        cancelAnimationFrame(anim)
        anim = 0
        list.scrollTop += shift * ROW()
        next += shift
      }
      target = next
      setActive(mod(target)) // the selection follows at once, not when the scroll lands
      toSlot(target)
    }

    const onEnter = () => {
      hover = true
      setOpen(true)
    }
    const onLeave = () => {
      hover = false
      setOpen(false)
    }
    const onDocDown = (e: PointerEvent) => {
      if (!subs.contains(e.target as Node)) setOpen(false)
    }
    const onItemClick = (e: MouseEvent) => {
      if (dragged) return
      const el = (e.target as HTMLElement).closest<HTMLElement>('.item')
      if (!el) return
      const k = items.indexOf(el)
      if (!isOpen()) return setOpen(true) // tap to open (touch)
      if (k === slotNow()) {
        if (!hover) setOpen(false)
        return
      }
      target = null
      setActive(mod(k))
      toSlot(k)
      if (!hover) setTimeout(() => setOpen(false), 400) // touch: pick and close
    }
    const onKey = (e: KeyboardEvent) => {
      const open = isOpen()
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault()
        if (!open) return setOpen(true)
        step(e.key === 'ArrowDown' ? 1 : -1)
      }
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault()
        setOpen(!open)
      }
      if (e.key === 'Escape') setOpen(false)
    }
    const onBlur = () => {
      if (!hover) setOpen(false)
    }
    // one source per mouse-wheel notch; a trackpad steps every 30px of travel
    const onWheel = (e: WheelEvent) => {
      if (!isOpen() || e.ctrlKey) return // a trackpad pinch zooms the map, not the picker
      e.preventDefault()
      wheelAcc += e.deltaMode === 1 ? e.deltaY * 40 : e.deltaY
      if (Math.abs(wheelAcc) >= 30) {
        step(Math.sign(wheelAcc))
        wheelAcc = 0
      }
    }
    // drag with the mouse while open (touch scrolls natively)
    const onDown = (e: PointerEvent) => {
      if (e.pointerType === 'mouse' && isOpen()) drag = { y: e.clientY, top: list.scrollTop, moved: false }
    }
    const onMove = (e: PointerEvent) => {
      if (!drag) return
      const dy = e.clientY - drag.y
      if (Math.abs(dy) > 3) {
        drag.moved = true
        list.style.scrollSnapType = 'none'
        list.scrollTop = drag.top - dy
      }
    }
    const onUp = () => {
      if (!drag) return
      const moved = drag.moved
      drag = null
      dragged = moved
      setTimeout(() => {
        dragged = false
      })
      list.style.scrollSnapType = ''
      if (moved) {
        target = null
        toSlot(slotNow())
        setTimeout(settleNow, 400)
      }
    }

    subs.addEventListener('mouseenter', onEnter)
    wheel.addEventListener('mouseleave', onLeave)
    document.addEventListener('pointerdown', onDocDown)
    list.addEventListener('click', onItemClick)
    list.addEventListener('keydown', onKey)
    list.addEventListener('blur', onBlur)
    list.addEventListener('scroll', onScroll, { passive: true })
    if (hasScrollEnd) list.addEventListener('scrollend', settleNow)
    list.addEventListener('wheel', onWheel, { passive: false })
    list.addEventListener('pointerdown', onDown)
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    toSlot(N + act, false)

    return () => {
      cancelAnimationFrame(anim)
      clearTimeout(settle)
      clearTimeout(showTimer)
      subs.removeEventListener('mouseenter', onEnter)
      wheel.removeEventListener('mouseleave', onLeave)
      document.removeEventListener('pointerdown', onDocDown)
      list.removeEventListener('click', onItemClick)
      list.removeEventListener('keydown', onKey)
      list.removeEventListener('blur', onBlur)
      list.removeEventListener('scroll', onScroll)
      list.removeEventListener('scrollend', settleNow)
      list.removeEventListener('wheel', onWheel)
      list.removeEventListener('pointerdown', onDown)
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
    }
  }, [N])

  return (
    <>
      <div className="label" id="subs-label">
        Subscription
      </div>
      <section ref={subsRef} className="subs" aria-labelledby="subs-label">
        <div className="wheel">
          <div
            ref={listRef}
            className="list"
            role="listbox"
            tabIndex={0}
            aria-label="Active subscription"
            aria-expanded={false}
            aria-activedescendant={`opt-${sources[active]?.id}`}
          >
            {[0, 1, 2].map((copy) =>
              sources.map((s, i) => (
                <div
                  key={`${copy}-${s.id}`}
                  className="item"
                  {...(copy === 1 ? { role: 'option', id: `opt-${s.id}` } : { 'aria-hidden': true })}
                  aria-selected={i === active}
                  style={{ '--c': s.color } as CSSProperties}
                >
                  <span className="in">
                    <i />
                    {s.name}
                    <span className="chev" aria-hidden="true">
                      ▾
                    </span>
                  </span>
                </div>
              )),
            )}
          </div>
        </div>
      </section>
    </>
  )
}
