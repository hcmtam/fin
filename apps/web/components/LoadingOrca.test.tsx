import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { LoadingOrca } from './LoadingOrca'

describe('LoadingOrca', () => {
  it('shows a Loading status with the orca while on', () => {
    const { container } = render(<LoadingOrca on />)
    const mask = screen.getByRole('status', { name: 'Loading' })
    expect(mask).toHaveClass('loading', 'on')
    expect(mask).toHaveTextContent('Loading...')
    expect(container.querySelector('.swimmer svg .tail path')).not.toBeNull()
    expect(container.querySelector('.swimmer svg ellipse')).not.toBeNull()
  })

  it('stays in the page but hidden and inert while off, so it can fade', () => {
    const { container } = render(<LoadingOrca on={false} />)
    const mask = container.querySelector('.loading')!
    expect(mask).not.toHaveClass('on')
    expect(mask).toHaveAttribute('aria-hidden', 'true')
    expect(mask).toHaveAttribute('inert')
  })
})
