import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { Toolbar } from './Toolbar'

const base = { onPlay() {}, onThemes() {}, onInfo() {} }

describe('Toolbar', () => {
  it('the chip shows the picked years, not the season', () => {
    const { rerender } = render(<Toolbar {...base} playing={false} years={[2019, 2020, 2021, 2022, 2023, 2024]} />)
    expect(screen.getByTestId('year-chip')).toHaveTextContent('2019–2024')
    expect(screen.queryByText('Winter')).not.toBeInTheDocument()
    rerender(<Toolbar {...base} playing={false} years={[2023]} />)
    expect(screen.getByTestId('year-chip')).toHaveTextContent(/^2023$/)
    rerender(<Toolbar {...base} playing={false} years={[2019, 2022, 2023]} />)
    expect(screen.getByTestId('year-chip')).toHaveTextContent('2019, 2022–2023')
  })

  it('the chip opens the year filter', () => {
    const onYears = vi.fn()
    render(<Toolbar {...base} playing={false} years={[2023]} onYears={onYears} yearsOpen />)
    const chip = screen.getByRole('button', { name: '2023' })
    expect(chip).toHaveAttribute('aria-haspopup', 'dialog')
    expect(chip).toHaveAttribute('aria-expanded', 'true')
    fireEvent.click(chip)
    expect(onYears).toHaveBeenCalledTimes(1)
  })

  it('shows no chip for a source with no data', () => {
    render(<Toolbar {...base} playing={false} years={null} />)
    expect(screen.queryByTestId('year-chip')).not.toBeInTheDocument()
  })

  it('toggle buttons expose aria-pressed', () => {
    render(<Toolbar {...base} playing />)
    expect(screen.getByRole('button', { name: 'Map theme' })).toHaveAttribute('aria-haspopup', 'dialog')
    expect(screen.getByRole('button', { name: 'Play' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.queryByRole('button', { name: 'Sightings' })).not.toBeInTheDocument()
  })

  it('fires handlers', () => {
    const h = { onPlay: vi.fn(), onThemes: vi.fn(), onInfo: vi.fn() }
    render(<Toolbar {...h} playing={false} />)
    for (const n of ['Play', 'Map theme', 'About the data'])
      fireEvent.click(screen.getByRole('button', { name: n }))
    Object.values(h).forEach((f) => expect(f).toHaveBeenCalledTimes(1))
  })

  it('brand fires onBrand on click, Enter and Space', () => {
    const onBrand = vi.fn()
    render(<Toolbar {...base} playing={false} onBrand={onBrand} />)
    const brand = screen.getByTitle('Back to start')
    fireEvent.click(brand)
    fireEvent.keyDown(brand, { key: 'Enter' })
    fireEvent.keyDown(brand, { key: ' ' })
    expect(onBrand).toHaveBeenCalledTimes(3)
  })
})
