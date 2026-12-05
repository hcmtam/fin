import { act, fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Story } from '@/lib/story'
import { createYearStore, type YearStore } from '@/lib/yearStore'
import { StoryDeck, chapterIndex } from './StoryDeck'

const story: Story = {
  title: 'A year at sea',
  intro: 'Intro text.',
  dataNote: 'Paths are inferred.',
  attribution: 'Map data © OSM',
  chapters: [
    { month: 0, heading: 'Winter heading', body: 'First para.\n\nSecond para.' },
    { month: 5, heading: 'Summer heading', body: 'Only para.' },
    { month: 8, heading: 'Fall heading', body: 'Fall para.' },
  ],
}
const current = () => document.querySelector('[data-pos="cur"]') ?? document.querySelector('.deck .card:not([aria-hidden])')

describe('StoryDeck', () => {
  let store: YearStore
  beforeEach(() => {
    store = createYearStore()
  })

  it('has the intro and one card per chapter, starting on the intro', () => {
    render(<StoryDeck story={story} badge="" onSeek={() => {}} store={store} />)
    expect(screen.getByRole('heading', { level: 1, name: 'A year at sea' })).toBeInTheDocument()
    expect(document.querySelectorAll('.deck .card')).toHaveLength(4)
    expect(screen.getByText('Summer · Jun')).toBeInTheDocument()
    expect(screen.getByText('First para.').tagName).toBe('P')
    expect(current()).toHaveTextContent('A year at sea')
  })

  it('stepping down moves the year to the next card, and round from the last to the intro', () => {
    const onSeek = vi.fn()
    render(<StoryDeck story={story} badge="" onSeek={onSeek} store={store} />)
    const deck = screen.getByRole('complementary', { name: 'Story' })
    fireEvent.keyDown(deck, { key: 'ArrowDown' })
    expect(onSeek).toHaveBeenLastCalledWith(0.5)
    expect(current()).toHaveTextContent('Winter heading')
    fireEvent.keyDown(deck, { key: 'ArrowDown' })
    fireEvent.keyDown(deck, { key: 'ArrowDown' })
    expect(onSeek).toHaveBeenLastCalledWith(8.5)
    fireEvent.keyDown(deck, { key: 'ArrowDown' })
    expect(onSeek).toHaveBeenLastCalledWith(0)
    expect(current()).toHaveTextContent('A year at sea')
    fireEvent.keyDown(deck, { key: 'ArrowUp' })
    expect(current()).toHaveTextContent('Fall heading')
  })

  it('follows the year when the ruler moves it, to the chapter covering that month', () => {
    render(<StoryDeck story={story} badge="" onSeek={() => {}} store={store} />)
    act(() => store.set(6.2)) // July: still the June chapter
    expect(current()).toHaveTextContent('Summer heading')
    act(() => store.set(11.5)) // December: the September chapter
    expect(current()).toHaveTextContent('Fall heading')
  })

  it('stays on the card it stepped to while the year eases there, even through other months', () => {
    render(<StoryDeck story={story} badge="" onSeek={() => {}} store={store} />)
    const deck = screen.getByRole('complementary', { name: 'Story' })
    for (let i = 0; i < 3; i++) fireEvent.keyDown(deck, { key: 'ArrowDown' }) // to the Sep chapter
    act(() => store.set(8.5))
    fireEvent.keyDown(deck, { key: 'ArrowDown' }) // round to the intro, t = 0, the short way via Dec
    act(() => store.set(11.2))
    act(() => store.set(11.9995)) // almost there
    act(() => store.set(11.9999))
    act(() => store.set(0))
    expect(current()).toHaveTextContent('A year at sea')
  })

  it('lets the neighbours peek in only while it moves', () => {
    vi.useFakeTimers()
    try {
      render(<StoryDeck story={story} badge="" onSeek={() => {}} store={store} />)
      const deck = screen.getByRole('complementary', { name: 'Story' })
      expect(deck).not.toHaveAttribute('data-moving') // at rest: no peek
      fireEvent.keyDown(deck, { key: 'ArrowDown' })
      expect(deck).toHaveAttribute('data-moving')
      act(() => vi.advanceTimersByTime(800))
      expect(deck).not.toHaveAttribute('data-moving')
    } finally {
      vi.useRealTimers()
    }
  })

  it('shows the source footer on chapter cards', () => {
    render(<StoryDeck story={story} badge="Sightings: GBIF" onSeek={() => {}} store={store} />)
    expect(screen.getAllByText('Sightings: GBIF')).toHaveLength(3)
  })

  it('chapterIndex wraps round the year', () => {
    const items = [{ month: null }, { month: 2 }, { month: 8 }]
    expect(chapterIndex(items, 0)).toBe(2) // Jan is still in the September chapter
    expect(chapterIndex(items, 2)).toBe(1)
    expect(chapterIndex(items, 9)).toBe(2)
  })
})
