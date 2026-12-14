import { act, fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { YearPicker } from './YearPicker'

const counts = { 2019: 3, 2020: 0, 2021: 5, 2022: 8 }

function Harness({ onChange = () => {} }: { onChange?: (y: number[]) => void }) {
  const [picked, setPicked] = useState([2019, 2020, 2021, 2022])
  return (
    <YearPicker open range={[2019, 2022]} counts={counts} picked={picked} onClose={() => {}}
      onChange={(y) => {
        setPicked(y)
        onChange(y)
      }} />
  )
}

describe('YearPicker', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('shows a bar per year with its count, pressed when picked', () => {
    render(<Harness />)
    expect(screen.getByRole('dialog', { name: 'Filter by year' })).toBeInTheDocument()
    const bar = screen.getByRole('button', { name: '2021, 5 sightings' })
    expect(bar).toHaveAttribute('aria-pressed', 'true')
    expect(bar).toHaveTextContent('5')
    expect(screen.getByRole('button', { name: '2020, 0 sightings' })).toBeInTheDocument()
  })

  it('a bar click toggles that year, and the text follows', () => {
    const onChange = vi.fn()
    render(<Harness onChange={onChange} />)
    fireEvent.click(screen.getByRole('button', { name: '2020, 0 sightings' }))
    expect(onChange).toHaveBeenLastCalledWith([2019, 2021, 2022])
    expect(screen.getByLabelText('Selected years')).toHaveValue('2019, 2021–2022')
  })

  it('typed years pick the bars after a pause', () => {
    const onChange = vi.fn()
    render(<Harness onChange={onChange} />)
    const field = screen.getByLabelText('Selected years')
    fireEvent.change(field, { target: { value: '2019, 2022' } })
    expect(onChange).not.toHaveBeenCalled()
    act(() => vi.advanceTimersByTime(600))
    expect(onChange).toHaveBeenLastCalledWith([2019, 2022])
    expect(screen.getByRole('button', { name: '2021, 5 sightings' })).toHaveAttribute('aria-pressed', 'false')
  })

  it('shows an error for text it cannot read, and clears it once fixed', () => {
    const onChange = vi.fn()
    render(<Harness onChange={onChange} />)
    const field = screen.getByLabelText('Selected years')
    fireEvent.change(field, { target: { value: '2019–20' } })
    fireEvent.keyDown(field, { key: 'Enter' })
    const err = screen.getByRole('alert')
    expect(err).toHaveTextContent('Invalid format. Use years or year spans, e.g. 2019, 2021–2023.')
    expect(err).toHaveClass('show')
    expect(field).toHaveAttribute('aria-invalid', 'true')
    expect(onChange).not.toHaveBeenCalled()
    fireEvent.change(field, { target: { value: '2021' } })
    fireEvent.keyDown(field, { key: 'Enter' })
    expect(err).not.toHaveClass('show')
    expect(onChange).toHaveBeenLastCalledWith([2021])
  })

  it('the info tip opens on click', () => {
    render(<Harness />)
    const tip = screen.getByRole('button', { name: 'Accepted format' })
    expect(tip).toHaveAttribute('aria-expanded', 'false')
    fireEvent.click(tip)
    expect(tip).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByRole('tooltip')).toHaveTextContent('Enter years separated by commas. Use a dash for a span. Example: 2019, 2021–2023')
  })

  it('the slider picks a span', () => {
    const onChange = vi.fn()
    render(<Harness onChange={onChange} />)
    fireEvent.change(screen.getByLabelText('From year'), { target: { value: '2021' } })
    expect(onChange).toHaveBeenLastCalledWith([2021, 2022])
  })
})
