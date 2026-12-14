import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { PodLegend } from './PodLegend'
import type { Group } from '@/lib/sources'
import { MOCK_SOURCE } from '@/lib/sources.mock'

const groups: Group[] = MOCK_SOURCE.groups

describe('PodLegend', () => {
  it('lists each group by name, with its family, and an eye to show or hide it', () => {
    render(<PodLegend groups={groups} hidden={[]} onToggle={() => {}} onFocus={() => {}} />)
    for (const name of ['J pod', 'K pod', 'L pod']) {
      expect(screen.getByRole('button', { name: new RegExp(`^${name}`) })).toBeInTheDocument()
      expect(screen.getByRole('button', { name: `Hide ${name}` })).toHaveAttribute('aria-pressed', 'true')
    }
    expect(screen.getAllByText('Southern Resident')).toHaveLength(3)
  })

  it('marks a hidden group: its eye is not pressed and offers to show it', () => {
    render(<PodLegend groups={groups} hidden={['K']} onToggle={() => {}} onFocus={() => {}} />)
    expect(screen.getByRole('button', { name: 'Show K pod' })).toHaveAttribute('aria-pressed', 'false')
  })

  it('the eye toggles that group, and does not move the map', () => {
    const onToggle = vi.fn()
    const onFocus = vi.fn()
    render(<PodLegend groups={groups} hidden={[]} onToggle={onToggle} onFocus={onFocus} />)
    fireEvent.click(screen.getByRole('button', { name: 'Hide L pod' }))
    expect(onToggle).toHaveBeenCalledWith('L')
    expect(onFocus).not.toHaveBeenCalled()
  })

  it('the name or icon focuses the map on that group, without toggling it', () => {
    const onToggle = vi.fn()
    const onFocus = vi.fn()
    render(<PodLegend groups={groups} hidden={[]} onToggle={onToggle} onFocus={onFocus} />)
    const row = screen.getByRole('button', { name: /^K pod/ })
    fireEvent.click(row.querySelector('.name')!)
    fireEvent.click(row.querySelector('.orca')!)
    expect(onFocus).toHaveBeenCalledTimes(2)
    expect(onFocus).toHaveBeenCalledWith('K')
    expect(onToggle).not.toHaveBeenCalled()
  })

  it('rings each icon in the group colour', () => {
    render(<PodLegend groups={groups.map((g) => (g.id === 'K' ? { ...g, color: '#123456' } : g))} hidden={[]} onToggle={() => {}} onFocus={() => {}} />)
    const icon = screen.getByRole('button', { name: /^K pod/ }).querySelector('.orca') as HTMLElement
    expect(icon.style.getPropertyValue('--c')).toBe('#123456')
  })

  it('shows any source’s own names', () => {
    const own: Group[] = [{ id: 'T46', name: 'T46s', family: "Bigg's", color: '#ffcf5a' }]
    render(<PodLegend groups={own} hidden={[]} onToggle={() => {}} onFocus={() => {}} />)
    expect(screen.getByRole('button', { name: /^T46s/ })).toBeInTheDocument()
  })

  it('renders nothing for a source with no groups', () => {
    const { container } = render(<PodLegend groups={[]} hidden={[]} onToggle={() => {}} onFocus={() => {}} />)
    expect(container).toBeEmptyDOMElement()
  })

  it('fades while the picker is still moving', () => {
    render(<PodLegend groups={groups} hidden={[]} onToggle={() => {}} onFocus={() => {}} waiting />)
    expect(screen.getByRole('group', { name: 'Pods' })).toHaveClass('wait')
  })
})
