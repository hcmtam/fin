import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { HEAT_PRESETS } from '@/lib/styleColors'
import { PresentationPicker } from './PresentationPicker'

const heat = HEAT_PRESETS.Blues!

describe('PresentationPicker', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('shows Path, Heat map and Dots as toggles, pressed when on', () => {
    render(<PresentationPicker heat={heat} styles={['path', 'dots']} onChange={() => {}} />)
    expect(screen.getByRole('group', { name: 'Presentation' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Path' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'Heat map' })).toHaveAttribute('aria-pressed', 'false')
    expect(screen.getByRole('button', { name: 'Dots' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('shows the heat map colours only while Heat map is on', () => {
    const { rerender } = render(<PresentationPicker heat={heat} styles={['path']} onChange={() => {}} />)
    expect(screen.queryByRole('img', { name: /Heat map colours/ })).not.toBeInTheDocument()
    rerender(<PresentationPicker heat={heat} styles={['path', 'heat']} onChange={() => {}} />)
    const key = screen.getByRole('img', { name: /Heat map colours/ })
    expect(key).toHaveTextContent('Most')
    expect(key).toHaveTextContent('None')
  })

  it('the pencil opens Edit Styles; while open the rail is covered and inert', () => {
    const onEdit = vi.fn()
    const { container, rerender } = render(<PresentationPicker heat={heat} styles={['path']} onChange={() => {}} onEdit={onEdit} />)
    const pencil = screen.getByRole('button', { name: 'Edit presentation style' })
    expect(pencil).toHaveAttribute('aria-haspopup', 'dialog')
    fireEvent.click(pencil)
    expect(onEdit).toHaveBeenCalledTimes(1)
    rerender(<PresentationPicker heat={heat} styles={['path']} onChange={() => {}} onEdit={onEdit} editing />)
    expect(container.querySelector('.present')).toHaveClass('editing')
    expect(container.querySelector('.present')).toHaveAttribute('inert')
  })

  it('turns a style on or off', () => {
    const onChange = vi.fn()
    render(<PresentationPicker heat={heat} styles={['path', 'dots']} onChange={onChange} />)
    fireEvent.click(screen.getByRole('button', { name: 'Heat map' }))
    expect(onChange).toHaveBeenLastCalledWith(['path', 'heat', 'dots'])
    fireEvent.click(screen.getByRole('button', { name: 'Path' }))
    expect(onChange).toHaveBeenLastCalledWith(['dots'])
  })

  it('refuses to switch off the last style, with a message for 3 seconds', () => {
    const onChange = vi.fn()
    render(<PresentationPicker heat={heat} styles={['path']} onChange={onChange} />)
    const msg = screen.getByRole('alert')
    expect(msg).not.toHaveClass('show')
    fireEvent.click(screen.getByRole('button', { name: 'Path' }))
    expect(onChange).not.toHaveBeenCalled()
    expect(msg).toHaveTextContent('Please select at least one presentation style.')
    expect(msg).toHaveClass('show')
    act(() => vi.advanceTimersByTime(2999))
    expect(msg).toHaveClass('show')
    act(() => vi.advanceTimersByTime(1))
    expect(msg).not.toHaveClass('show')
  })
})
