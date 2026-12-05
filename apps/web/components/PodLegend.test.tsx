import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { PodLegend } from './PodLegend'
import { SOURCES, type Group } from '@/lib/sources'

const groups: Group[] = SOURCES[0]!.groups

describe('PodLegend', () => {
  it('lists each group by name, with its family, as a toggle', () => {
    render(<PodLegend groups={groups} hidden={[]} onToggle={() => {}} />)
    for (const name of ['J pod', 'K pod', 'L pod'])
      expect(screen.getByRole('button', { name: new RegExp(`^${name}`) })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getAllByText('Southern Resident')).toHaveLength(3)
  })

  it('marks a hidden group as not pressed', () => {
    render(<PodLegend groups={groups} hidden={['K']} onToggle={() => {}} />)
    expect(screen.getByRole('button', { name: /^K pod/ })).toHaveAttribute('aria-pressed', 'false')
  })

  it('clicking a row toggles that group', () => {
    const onToggle = vi.fn()
    render(<PodLegend groups={groups} hidden={[]} onToggle={onToggle} />)
    fireEvent.click(screen.getByRole('button', { name: /^L pod/ }))
    expect(onToggle).toHaveBeenCalledWith('L')
  })

  it('rings each icon in the group colour', () => {
    render(<PodLegend groups={groups.map((g) => (g.id === 'K' ? { ...g, color: '#123456' } : g))} hidden={[]} onToggle={() => {}} />)
    const icon = screen.getByRole('button', { name: /^K pod/ }).querySelector('.orca') as HTMLElement
    expect(icon.style.getPropertyValue('--c')).toBe('#123456')
  })

  it('shows any source’s own names', () => {
    const own: Group[] = [{ id: 'T46', name: 'T46s', family: "Bigg's", color: '#ffcf5a' }]
    render(<PodLegend groups={own} hidden={[]} onToggle={() => {}} />)
    expect(screen.getByRole('button', { name: /^T46s/ })).toBeInTheDocument()
  })

  it('renders nothing for a source with no groups', () => {
    const { container } = render(<PodLegend groups={[]} hidden={[]} onToggle={() => {}} />)
    expect(container).toBeEmptyDOMElement()
  })

  it('fades while the picker is still moving', () => {
    render(<PodLegend groups={groups} hidden={[]} onToggle={() => {}} waiting />)
    expect(screen.getByRole('group', { name: 'Pods' })).toHaveClass('wait')
  })
})
