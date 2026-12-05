import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { SubscriptionPicker, type PickerSource } from './SubscriptionPicker'

const sources: PickerSource[] = [
  { id: 'mock', name: 'Illustrative', color: '#fff', connected: true },
  { id: 'gbif', name: 'GBIF', color: '#4fd1c5', connected: true },
  { id: 'obis', name: 'OBIS', color: '#8cc2ff', connected: false },
]
const selected = () => screen.getAllByRole('option').find((o) => o.getAttribute('aria-selected') === 'true')

describe('SubscriptionPicker', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('shows the label as written and one option per source', () => {
    render(<SubscriptionPicker sources={sources} onShow={() => {}} />)
    expect(screen.getByText('Subscription')).toBeInTheDocument()
    expect(screen.getAllByRole('option')).toHaveLength(3)
    expect(selected()).toHaveTextContent('Illustrative')
  })

  it('marks sources that are not connected', () => {
    render(<SubscriptionPicker sources={sources} onShow={() => {}} />)
    expect(screen.getByRole('option', { name: /OBIS/ })).toHaveTextContent('· not connected')
  })

  it('arrow keys open, step and wrap round', () => {
    render(<SubscriptionPicker sources={sources} onShow={() => {}} />)
    const list = screen.getByRole('listbox')
    fireEvent.keyDown(list, { key: 'ArrowDown' }) // opens
    expect(list.closest('.subs')).toHaveClass('open')
    fireEvent.keyDown(list, { key: 'ArrowDown' })
    expect(selected()).toHaveTextContent('GBIF')
    fireEvent.keyDown(list, { key: 'ArrowUp' })
    fireEvent.keyDown(list, { key: 'ArrowUp' })
    expect(selected()).toHaveTextContent('OBIS')
    fireEvent.keyDown(list, { key: 'Escape' })
    expect(list.closest('.subs')).not.toHaveClass('open')
  })

  it('shows the new source only after it has been still for the delay', () => {
    const onShow = vi.fn()
    const onWaiting = vi.fn()
    render(<SubscriptionPicker sources={sources} onShow={onShow} onWaiting={onWaiting} />)
    const list = screen.getByRole('listbox')
    fireEvent.keyDown(list, { key: 'ArrowDown' })
    fireEvent.keyDown(list, { key: 'ArrowDown' })
    expect(onWaiting).toHaveBeenLastCalledWith(true)
    act(() => vi.advanceTimersByTime(200))
    fireEvent.keyDown(list, { key: 'ArrowDown' }) // keeps moving: the wait restarts
    act(() => vi.advanceTimersByTime(200))
    expect(onShow).not.toHaveBeenCalled()
    act(() => vi.advanceTimersByTime(300)) // the wait restarts when the step lands
    expect(onShow).toHaveBeenCalledTimes(1)
    expect(onShow).toHaveBeenCalledWith(2)
    expect(onWaiting).toHaveBeenLastCalledWith(false)
  })
})
