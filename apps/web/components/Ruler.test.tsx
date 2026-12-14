import { act, fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { Ruler } from './Ruler'
import { createYearStore } from '@/lib/yearStore'

/** the tick in the middle copy of the tape (the others are aria-hidden) */
const tick = (name: string) => screen.getAllByText(name).map((e) => e.closest('.tick')!).find((t) => !t.hasAttribute('aria-hidden'))!


describe('Ruler', () => {
  let store: ReturnType<typeof createYearStore>
  beforeEach(() => {
    store = createYearStore()
  })

  it('shows no sighting counts', () => {
    render(<Ruler onSeek={() => {}} store={store} />)
    expect(screen.queryByText(/J \d+ · K/)).not.toBeInTheDocument()
  })

  it('clicking the Jun tick moves to mid-June (needle on the Jun line)', () => {
    const onSeek = vi.fn()
    render(<Ruler onSeek={onSeek} store={store} />)
    fireEvent.click(tick('Jun'))
    expect(onSeek).toHaveBeenCalledWith(5.5)
  })

  it('dragging 10 ticks left from t=11 comes round to t=9', () => {
    store.set(11)
    const onSeek = vi.fn()
    render(<Ruler onSeek={onSeek} store={store} />)
    const ruler = screen.getByRole('slider')
    fireEvent.pointerDown(ruler, { clientX: 0, pointerId: 1 })
    fireEvent.pointerMove(ruler, { clientX: -1400, pointerId: 1 })
    expect(onSeek.mock.lastCall![0]).toBeCloseTo(9)
    expect(onSeek.mock.lastCall![1]).toEqual({ instant: true })
  })

  it('scrolling moves the tape like a drag: down or right is later, up or left earlier', () => {
    store.set(3)
    const onSeek = vi.fn()
    render(<Ruler onSeek={onSeek} store={store} />)
    const ruler = screen.getByRole('slider')
    fireEvent.wheel(ruler, { deltaY: 140 })
    expect(onSeek.mock.lastCall![0]).toBeCloseTo(4)
    expect(onSeek.mock.lastCall![1]).toEqual({ instant: true })
    fireEvent.wheel(ruler, { deltaX: -70 })
    expect(onSeek.mock.lastCall![0]).toBeCloseTo(2.5)
  })

  it('when a scroll stops, the needle settles on the shown month\'s label', () => {
    vi.useFakeTimers()
    try {
      store.set(3.5)
      const onSeek = vi.fn<(t: number, opts?: { instant?: boolean }) => void>((t) => store.set(t))
      render(<Ruler onSeek={onSeek} store={store} />)
      const ruler = screen.getByRole('slider')
      fireEvent.wheel(ruler, { deltaY: 84 }) // to t=4.1: just into May, between the Apr and May labels
      fireEvent.wheel(ruler, { deltaY: 14 })
      expect(onSeek.mock.lastCall![0]).toBeCloseTo(4.2)
      act(() => vi.advanceTimersByTime(400))
      expect(onSeek.mock.lastCall![0]).toBeCloseTo(4.5) // on the May label
      expect(onSeek.mock.lastCall![1]?.instant).not.toBe(true) // glides there
      expect(ruler).toHaveAttribute('aria-valuetext', 'May · Spring')
    } finally {
      vi.useRealTimers()
    }
  })

  it('when a drag ends, the needle settles on the shown month\'s label', () => {
    store.set(11.5)
    const onSeek = vi.fn<(t: number, opts?: { instant?: boolean }) => void>((t) => store.set(t))
    render(<Ruler onSeek={onSeek} store={store} />)
    const ruler = screen.getByRole('slider')
    fireEvent.pointerDown(ruler, { clientX: 0, pointerId: 1 })
    fireEvent.pointerMove(ruler, { clientX: -1400 + 70 + 14, pointerId: 1 }) // t ≈ 8.9: late Sep, near the Oct boundary
    expect(onSeek.mock.lastCall![0]).toBeCloseTo(8.9)
    fireEvent.pointerUp(ruler, { clientX: -1400 + 70 + 14, pointerId: 1 })
    expect(onSeek.mock.lastCall![0]).toBeCloseTo(8.5) // on the Sep label
    expect(onSeek.mock.lastCall![1]?.instant).not.toBe(true)
  })

  it('scrolling back from Jan comes round to Dec', () => {
    store.set(0.2)
    const onSeek = vi.fn()
    render(<Ruler onSeek={onSeek} store={store} />)
    fireEvent.wheel(screen.getByRole('slider'), { deltaY: -70 })
    expect(onSeek.mock.lastCall![0]).toBeCloseTo(11.7)
  })

  it('leaves a pinch to the map', () => {
    const onSeek = vi.fn()
    render(<Ruler onSeek={onSeek} store={store} />)
    fireEvent.wheel(screen.getByRole('slider'), { deltaY: 50, ctrlKey: true })
    expect(onSeek).not.toHaveBeenCalled()
  })

  it('ArrowRight at Dec comes round to Jan', () => {
    store.set(11.2)
    const onSeek = vi.fn()
    render(<Ruler onSeek={onSeek} store={store} />)
    fireEvent.keyDown(screen.getByRole('slider'), { key: 'ArrowRight' })
    expect(onSeek).toHaveBeenCalledWith(0.5, { instant: true })
  })

  it('ArrowLeft at Jan comes round to Dec', () => {
    const onSeek = vi.fn()
    render(<Ruler onSeek={onSeek} store={store} />)
    fireEvent.keyDown(screen.getByRole('slider'), { key: 'ArrowLeft' })
    expect(onSeek).toHaveBeenCalledWith(11.5, { instant: true })
  })

  it('ArrowRight seeks to the next month', () => {
    const onSeek = vi.fn()
    render(<Ruler onSeek={onSeek} store={store} />)
    fireEvent.keyDown(screen.getByRole('slider'), { key: 'ArrowRight' })
    expect(onSeek).toHaveBeenCalledWith(1.5, { instant: true })
  })

  it('marks the current tick and updates the readout from the store', () => {
    render(<Ruler onSeek={() => {}} store={store} />)
    act(() => store.set(6.2))
    expect(tick('Jul')).toHaveClass('cur')
    expect(tick('Jun')).not.toHaveClass('cur')
    expect(screen.getByRole('slider')).toHaveAttribute('aria-valuetext', 'Jul · Summer')
    expect(screen.getByRole('slider')).toHaveAttribute('aria-valuenow', '6')
  })

  it('writes the tape transform without React re-render, in the middle copy', () => {
    const { container } = render(<Ruler onSeek={() => {}} store={store} />)
    act(() => store.set(2))
    expect((container.querySelector('.tape') as HTMLElement).style.transform).toBe('translateX(-1960px)')
  })

  it('shows no month readout above the tape', () => {
    const { container } = render(<Ruler onSeek={() => {}} store={store} />)
    expect(container.querySelector('.readout')).toBeNull()
  })
})
