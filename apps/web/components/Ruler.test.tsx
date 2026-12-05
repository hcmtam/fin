import { act, fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { Ruler } from './Ruler'
import { createYearStore } from '@/lib/yearStore'
import type { MonthCount } from '@/lib/year'

/** the tick in the middle copy of the tape (the others are aria-hidden) */
const tick = (name: string) => screen.getAllByText(name).map((e) => e.closest('.tick')!).find((t) => !t.hasAttribute('aria-hidden'))!

const counts: MonthCount[] = Array.from({ length: 12 }, (_, i) => ({ all: 22 + i, by: { J: 12 + i, K: 4, L: 6 } }))

describe('Ruler', () => {
  let store: ReturnType<typeof createYearStore>
  beforeEach(() => {
    store = createYearStore()
  })

  it('shows counts per tick', () => {
    render(<Ruler counts={counts} onSeek={() => {}} store={store} />)
    expect(screen.getAllByText('J 12 · K 4 · L 6')).toHaveLength(3) // the tape is drawn three times
  })

  it('clicking the Jun tick moves to mid-June (needle on the Jun line)', () => {
    const onSeek = vi.fn()
    render(<Ruler counts={counts} onSeek={onSeek} store={store} />)
    fireEvent.click(tick('Jun'))
    expect(onSeek).toHaveBeenCalledWith(5.5)
  })

  it('dragging 10 ticks left from t=11 comes round to t=9', () => {
    store.set(11)
    const onSeek = vi.fn()
    render(<Ruler counts={counts} onSeek={onSeek} store={store} />)
    const ruler = screen.getByRole('slider')
    fireEvent.pointerDown(ruler, { clientX: 0, pointerId: 1 })
    fireEvent.pointerMove(ruler, { clientX: -1400, pointerId: 1 })
    expect(onSeek.mock.lastCall![0]).toBeCloseTo(9)
    expect(onSeek.mock.lastCall![1]).toEqual({ instant: true })
  })

  it('ArrowRight at Dec comes round to Jan', () => {
    store.set(11.2)
    const onSeek = vi.fn()
    render(<Ruler counts={counts} onSeek={onSeek} store={store} />)
    fireEvent.keyDown(screen.getByRole('slider'), { key: 'ArrowRight' })
    expect(onSeek).toHaveBeenCalledWith(0.5, { instant: true })
  })

  it('ArrowLeft at Jan comes round to Dec', () => {
    const onSeek = vi.fn()
    render(<Ruler counts={counts} onSeek={onSeek} store={store} />)
    fireEvent.keyDown(screen.getByRole('slider'), { key: 'ArrowLeft' })
    expect(onSeek).toHaveBeenCalledWith(11.5, { instant: true })
  })

  it('ArrowRight seeks to the next month', () => {
    const onSeek = vi.fn()
    render(<Ruler counts={counts} onSeek={onSeek} store={store} />)
    fireEvent.keyDown(screen.getByRole('slider'), { key: 'ArrowRight' })
    expect(onSeek).toHaveBeenCalledWith(1.5, { instant: true })
  })

  it('marks the current tick and updates the readout from the store', () => {
    render(<Ruler counts={counts} onSeek={() => {}} store={store} />)
    act(() => store.set(6.2))
    expect(tick('Jul')).toHaveClass('cur')
    expect(tick('Jun')).not.toHaveClass('cur')
    expect(screen.getByRole('slider')).toHaveAttribute('aria-valuetext', 'Jul · Summer')
    expect(screen.getByRole('slider')).toHaveAttribute('aria-valuenow', '6')
  })

  it('writes the tape transform without React re-render, in the middle copy', () => {
    const { container } = render(<Ruler counts={counts} onSeek={() => {}} store={store} />)
    act(() => store.set(2))
    expect((container.querySelector('.tape') as HTMLElement).style.transform).toBe('translateX(-1960px)')
  })

  it('shows no month readout above the tape', () => {
    const { container } = render(<Ruler counts={counts} onSeek={() => {}} store={store} />)
    expect(container.querySelector('.readout')).toBeNull()
  })
})
