import { act, fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { createYearStore } from '@/lib/yearStore'
import { MonthTimeline } from './MonthTimeline'

const counts = [5, 20, 49, 46, 96, 171, 141, 87, 136, 77, 36, 22]
const days = [7.4, 5.6, 11, 8, 2.4, 5, 12.4, 8, 21.2, 13.8, 20.6, 14]
const bars = () => Array.from(document.querySelectorAll<SVGRectElement>('.mtl-bar'))
const lit = () => bars().findIndex((b) => b.classList.contains('on'))

describe('MonthTimeline', () => {
  it('draws a bar a month and the whale-days line, with a key', () => {
    render(<MonthTimeline counts={counts} whaleDays={days} store={createYearStore(0.5)} countsName="GBIF sightings" />)
    expect(bars()).toHaveLength(12)
    expect(document.querySelector('.mtl-days')).toHaveAttribute('d', expect.stringMatching(/^M/))
    expect(screen.getByText('GBIF sightings')).toBeInTheDocument()
    expect(screen.getByRole('img', { name: /GBIF sightings per month/ })).toBeInTheDocument()
  })

  it('lights the month the year is in, and follows the year as it moves', () => {
    const store = createYearStore(0.5)
    render(<MonthTimeline counts={counts} whaleDays={days} store={store} countsName="GBIF sightings" />)
    expect(lit()).toBe(0)
    const needle = document.querySelector('.mtl-needle')!
    const before = needle.getAttribute('transform')
    act(() => store.set(6.5))
    expect(lit()).toBe(6)
    expect(needle.getAttribute('transform')).not.toBe(before)
  })

  it('scrolling over it moves the year later, like the ruler', () => {
    const store = createYearStore(2.5)
    const onSeek = vi.fn()
    render(<MonthTimeline counts={counts} whaleDays={days} store={store} countsName="GBIF sightings" onSeek={onSeek} />)
    fireEvent.wheel(document.querySelector('.mtl svg')!, { deltaY: 40 })
    expect(onSeek).toHaveBeenCalledWith(expect.any(Number), { instant: true })
    expect(onSeek.mock.calls[0]![0]).toBeGreaterThan(2.5)
  })

  it('after a scroll it settles on the month, unless something else moved the year meanwhile', () => {
    vi.useFakeTimers()
    try {
      const store = createYearStore(2.5)
      const onSeek = vi.fn((t: number) => store.set(t))
      render(<MonthTimeline counts={counts} whaleDays={days} store={store} countsName="GBIF sightings" onSeek={onSeek} />)
      const svg = document.querySelector('.mtl svg')!
      fireEvent.wheel(svg, { deltaY: 70 })
      vi.advanceTimersByTime(200)
      expect(onSeek).toHaveBeenLastCalledWith(3.5) // 2.5 + half a month, settled on Apr's label

      // a scroll, then a click elsewhere (a ruler tick, a story card) starts moving the year:
      // the scroll's settle must not pull it back
      fireEvent.wheel(svg, { deltaY: 70 })
      onSeek.mockClear()
      act(() => store.set(8.5))
      vi.advanceTimersByTime(200)
      expect(onSeek).not.toHaveBeenCalled()
    } finally {
      vi.useRealTimers()
    }
  })

  it('clicking a month goes to it', () => {
    const onSeek = vi.fn()
    render(<MonthTimeline counts={counts} whaleDays={days} store={createYearStore(0.5)} countsName="GBIF sightings" onSeek={onSeek} />)
    fireEvent.click(document.querySelectorAll('.mtl-hit')[8]!)
    expect(onSeek).toHaveBeenCalledWith(8.5)
  })

  it('dragging across it scrubs the year under the pointer, then settles on the month', () => {
    const onSeek = vi.fn()
    render(<MonthTimeline counts={counts} whaleDays={days} store={createYearStore(0.5)} countsName="GBIF sightings" onSeek={onSeek} />)
    const svg = document.querySelector('.mtl svg')!
    // drawn 640 px wide at the left of the screen: screen x = SVG x
    svg.getBoundingClientRect = () => ({ left: 0, top: 0, width: 640, height: 132, right: 640, bottom: 132, x: 0, y: 0, toJSON() {} })
    const mid = (m: number) => {
      const b = document.querySelectorAll('.mtl-bar')[m]!
      return Number(b.getAttribute('x')) + Number(b.getAttribute('width')) / 2
    }
    fireEvent.pointerDown(svg, { clientX: mid(2), pointerId: 1 })
    fireEvent.pointerMove(svg, { clientX: mid(7), pointerId: 1 })
    const [t, opts] = onSeek.mock.calls.at(-1)!
    expect(t).toBeCloseTo(7.5, 1)
    expect(opts).toEqual({ instant: true })
    fireEvent.pointerUp(svg, { clientX: mid(7) + 3, pointerId: 1 })
    expect(onSeek).toHaveBeenLastCalledWith(7.5)
    // the click that ends a drag does not also jump to a month
    onSeek.mockClear()
    fireEvent.click(document.querySelectorAll('.mtl-hit')[2]!)
    expect(onSeek).not.toHaveBeenCalled()
  })

  it('without onSeek it only follows the year: no wheel, no clicks', () => {
    render(<MonthTimeline counts={counts} whaleDays={days} store={createYearStore(0.5)} countsName="GBIF sightings" />)
    expect(document.querySelectorAll('.mtl-hit')).toHaveLength(0)
    // the page under it keeps scrolling
    expect(fireEvent.wheel(document.querySelector('.mtl svg')!, { deltaY: 40 })).toBe(true)
  })
})
