import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { Toolbar } from './Toolbar'

const base = { onPlay() {}, onToggleDots() {}, onThemes() {}, onInfo() {} }

describe('Toolbar', () => {
  it('the chip shows the data years, not the season', () => {
    const { rerender } = render(<Toolbar {...base} dotsOn playing={false} years={[2019, 2024]} />)
    expect(screen.getByTestId('year-chip')).toHaveTextContent('2019–2024')
    expect(screen.queryByText('Winter')).not.toBeInTheDocument()
    rerender(<Toolbar {...base} dotsOn playing={false} years={[2023, 2023]} />)
    expect(screen.getByTestId('year-chip')).toHaveTextContent(/^2023$/)
  })

  it('shows no chip for a source with no data', () => {
    render(<Toolbar {...base} dotsOn playing={false} years={null} />)
    expect(screen.queryByTestId('year-chip')).not.toBeInTheDocument()
  })

  it('toggle buttons expose aria-pressed', () => {
    render(<Toolbar {...base} dotsOn={false} playing />)
    expect(screen.getByRole('button', { name: 'Sightings' })).toHaveAttribute('aria-pressed', 'false')
    expect(screen.getByRole('button', { name: 'Map theme' })).toHaveAttribute('aria-haspopup', 'dialog')
    expect(screen.getByRole('button', { name: 'Play' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'Sightings' })).not.toHaveClass('on')
  })

  it('fires handlers', () => {
    const h = { onPlay: vi.fn(), onToggleDots: vi.fn(), onThemes: vi.fn(), onInfo: vi.fn() }
    render(<Toolbar {...h} dotsOn playing={false} />)
    for (const n of ['Play', 'Sightings', 'Map theme', 'About the data'])
      fireEvent.click(screen.getByRole('button', { name: n }))
    Object.values(h).forEach((f) => expect(f).toHaveBeenCalledTimes(1))
  })

  it('brand fires onBrand on click, Enter and Space', () => {
    const onBrand = vi.fn()
    render(<Toolbar {...base} dotsOn playing={false} onBrand={onBrand} />)
    const brand = screen.getByTitle('Back to start')
    fireEvent.click(brand)
    fireEvent.keyDown(brand, { key: 'Enter' })
    fireEvent.keyDown(brand, { key: ' ' })
    expect(onBrand).toHaveBeenCalledTimes(3)
  })
})
