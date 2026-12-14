import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { stepsOf } from '@/lib/yearSteps'
import { RulerMode, YearRuler } from './YearRuler'

const steps = stepsOf([2019, 2022])

describe('YearRuler', () => {
  it("shows each picked year's seasons, the year over its Spring", () => {
    render(<YearRuler steps={steps} index={0} onStep={() => {}} />)
    expect(screen.getAllByText('Spring')).toHaveLength(2)
    expect(screen.getByText('2019')).toBeInTheDocument()
    expect(screen.getByText('2022')).toBeInTheDocument()
    expect(screen.getByRole('slider', { name: 'Season and year' })).toHaveAttribute('aria-valuetext', '2019 · Spring')
  })

  it('clicking a tick picks that season of that year', () => {
    const onStep = vi.fn()
    render(<YearRuler steps={steps} index={0} onStep={onStep} />)
    fireEvent.click(screen.getByText('2022').closest('.tick')!)
    expect(onStep).toHaveBeenCalledWith(4)
  })

  it('arrow keys step, and stop at the ends', () => {
    const onStep = vi.fn()
    const { rerender } = render(<YearRuler steps={steps} index={0} onStep={onStep} />)
    const slider = screen.getByRole('slider')
    fireEvent.keyDown(slider, { key: 'ArrowLeft' })
    expect(onStep).not.toHaveBeenCalled()
    fireEvent.keyDown(slider, { key: 'ArrowRight' })
    expect(onStep).toHaveBeenLastCalledWith(1)
    rerender(<YearRuler steps={steps} index={7} onStep={onStep} />)
    fireEvent.keyDown(slider, { key: 'ArrowRight' })
    expect(onStep).toHaveBeenCalledTimes(1)
  })
})

describe('RulerMode', () => {
  it('switches between Seasons and Year by year', () => {
    const onMode = vi.fn()
    render(<RulerMode mode="seasons" onMode={onMode} />)
    expect(screen.getByRole('button', { name: 'Seasons' })).toHaveAttribute('aria-pressed', 'true')
    fireEvent.click(screen.getByRole('button', { name: 'Year by year' }))
    expect(onMode).toHaveBeenCalledWith('years')
  })

  it('See graph toggles the graph on and off', () => {
    const onGraph = vi.fn()
    const { rerender } = render(<RulerMode mode="seasons" onMode={() => {}} graph={false} onGraph={onGraph} />)
    const btn = screen.getByRole('button', { name: 'See graph' })
    expect(btn).toHaveAttribute('aria-pressed', 'false')
    fireEvent.click(btn)
    expect(onGraph).toHaveBeenCalledWith(true)
    rerender(<RulerMode mode="seasons" onMode={() => {}} graph onGraph={onGraph} />)
    expect(btn).toHaveAttribute('aria-pressed', 'true')
    fireEvent.click(btn)
    expect(onGraph).toHaveBeenLastCalledWith(false)
    // turning the graph on leaves the ruler mode alone
    expect(screen.getByRole('button', { name: 'Seasons' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('without years to step through, offers only See graph', () => {
    render(<RulerMode mode="seasons" onMode={() => {}} years={false} onGraph={() => {}} />)
    expect(screen.queryByRole('button', { name: 'Year by year' })).toBeNull()
    expect(screen.getByRole('button', { name: 'See graph' })).toBeInTheDocument()
  })
})
