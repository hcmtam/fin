import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Credit, StoryCard, Story } from '@/lib/story'
import { createYearStore, type YearStore } from '@/lib/yearStore'
import { StoryDeck, chapterIndex } from './StoryDeck'

const primary: Credit = { role: 'primary', publisher: 'PLOS ONE', title: 'Diet', authors: 'Hanson et al.', year: 2021, url: 'https://x.test/hanson' }
const also: Credit = { role: 'also', publisher: 'PeerJ', title: 'Presence', authors: 'Shields', year: 2023, url: 'https://x.test/shields' }
const photo = { src: 'https://x.test/orca.jpg', alt: 'Orcas off the coast', credit: 'NOAA', license: 'Public domain', page: 'https://x.test/orca' }
const cardAt = (month: number, title: string, orcas: string, extra: Partial<StoryCard> = {}): StoryCard => ({
  id: `month-${month}`,
  version: 1,
  status: 'draft',
  updatedAt: '2026-12-06',
  period: { kind: 'month', month, season: 'winter', year: null },
  title,
  subtitle: `${title} subtitle`,
  sourceLabel: 'Based on peer-reviewed research',
  credits: [primary],
  image: null,
  tabs: [
    { id: 'orcas', label: 'The orcas', body: orcas },
    { id: 'story', label: 'The story', body: `${title} story.` },
    { id: 'see', label: 'See it', body: 'Chart text.', chart: true },
  ],
  ...extra,
})
const story: Story = {
  title: 'A year at sea',
  intro: 'Intro text.',
  dataNote: 'Paths are inferred.',
  attribution: 'Map data © OSM',
  series: { srkwDays: { name: 'SRKW whale days', values: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], caption: 'Days present.' } },
  cards: [
    cardAt(0, 'Winter heading', 'First para.\n\nSecond para.', { image: photo, credits: [primary, also] }),
    cardAt(5, 'Summer heading', 'Only para.'),
    cardAt(8, 'Fall heading', 'Fall para.'),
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
    expect(onSeek).toHaveBeenLastCalledWith(0.5) // the intro sits on the Jan label
    expect(current()).toHaveTextContent('A year at sea')
    fireEvent.keyDown(deck, { key: 'ArrowUp' })
    expect(current()).toHaveTextContent('Fall heading')
  })

  it('back to start (the brand) returns to the intro with the needle on the Jan label', () => {
    const onSeek = vi.fn()
    const { rerender } = render(<StoryDeck story={story} badge="" onSeek={onSeek} store={store} home={0} />)
    fireEvent.keyDown(screen.getByRole('complementary', { name: 'Story' }), { key: 'ArrowDown' })
    fireEvent.keyDown(screen.getByRole('complementary', { name: 'Story' }), { key: 'ArrowDown' })
    rerender(<StoryDeck story={story} badge="" onSeek={onSeek} store={store} home={1} />)
    expect(onSeek).toHaveBeenLastCalledWith(0.5)
    expect(current()).toHaveTextContent('A year at sea')
  })

  it('a wheel over a card that fits never steps the deck or moves the year', () => {
    const onSeek = vi.fn()
    render(<StoryDeck story={story} badge="" onSeek={onSeek} store={store} />)
    for (let i = 0; i < 5; i++) fireEvent.wheel(current()!, { deltaY: 120 })
    fireEvent.wheel(current()!, { deltaY: -120 })
    expect(onSeek).not.toHaveBeenCalled()
    expect(current()).toHaveTextContent('A year at sea')
  })

  it('a wheel over a long card scrolled to its end stays on that card', () => {
    const onSeek = vi.fn()
    render(<StoryDeck story={story} badge="" onSeek={onSeek} store={store} />)
    const card = current() as HTMLElement
    Object.defineProperty(card, 'scrollHeight', { configurable: true, value: 900 })
    Object.defineProperty(card, 'clientHeight', { configurable: true, value: 300 })
    card.scrollTop = 600 // at the end
    fireEvent.wheel(card, { deltaY: 120 })
    card.scrollTop = 0 // at the top
    fireEvent.wheel(card, { deltaY: -120 })
    expect(onSeek).not.toHaveBeenCalled()
    expect(current()).toHaveTextContent('A year at sea')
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

  it('opens each card on the orcas tab, and a tab click shows that tab alone', () => {
    render(<StoryDeck story={story} badge="" onSeek={() => {}} store={store} />)
    const card = document.querySelectorAll<HTMLElement>('.deck .card')[1]! // January
    const tabs = within(card).getAllByRole('tab', { hidden: true })
    expect(tabs.map((t) => t.textContent)).toEqual(['The orcas', 'The story', 'See it'])
    expect(tabs[0]).toHaveAttribute('aria-selected', 'true')
    expect(within(card).getByText('First para.')).toBeVisible()
    fireEvent.click(tabs[1]!)
    expect(tabs[1]).toHaveAttribute('aria-selected', 'true')
    expect(within(card).getByText('Winter heading story.')).toBeVisible()
    expect(within(card).getByText('First para.')).not.toBeVisible()
  })

  it('draws the month chart on the See it tab', () => {
    render(<StoryDeck story={story} badge="" onSeek={() => {}} store={store} />)
    const card = document.querySelectorAll<HTMLElement>('.deck .card')[2]! // June
    fireEvent.click(within(card).getByRole('tab', { name: 'See it', hidden: true }))
    // the bars are drawn for the eye; the table below them is what a screen reader gets
    expect(card.querySelectorAll('.chart svg rect')).toHaveLength(12)
    expect(within(card).getByText('Days present.')).toBeInTheDocument()
  })

  it('gives screen readers the chart as a table, the card’s month marked', () => {
    render(<StoryDeck story={story} badge="" onSeek={() => {}} store={store} />)
    const card = document.querySelectorAll<HTMLElement>('.deck .card')[2]! // June
    fireEvent.click(within(card).getByRole('tab', { name: 'See it', hidden: true }))
    const table = within(card).getByRole('table', { name: 'SRKW whale days by month', hidden: true })
    const rows = within(table).getAllByRole('row', { hidden: true })
    expect(rows).toHaveLength(12)
    expect(rows[5]).toHaveAttribute('aria-current', 'true')
    expect(rows[5]).toHaveTextContent('Jun')
  })

  it('shows the photo, and credits at the bottom with the overflow sent to About the data', () => {
    const onMoreCredits = vi.fn()
    render(<StoryDeck story={story} badge="" onSeek={() => {}} onMoreCredits={onMoreCredits} store={store} />)
    const card = document.querySelectorAll<HTMLElement>('.deck .card')[1]! // January
    expect(within(card).getByRole('img', { name: 'Orcas off the coast', hidden: true })).toHaveAttribute('src', photo.src)
    const credit = card.querySelector('.credit')!
    expect(credit).toHaveTextContent('Based on peer-reviewed research: Hanson et al. (2021), PLOS ONE')
    expect(credit).toHaveTextContent('Photo: NOAA, Public domain')
    expect(credit).not.toHaveTextContent('Shields')
    fireEvent.click(within(card).getByRole('button', { name: '+1 more credit in About the data', hidden: true }))
    expect(onMoreCredits).toHaveBeenCalledOnce()
  })

  it('keeps the cards out of view out of the tab order', () => {
    render(<StoryDeck story={story} badge="" onSeek={() => {}} store={store} />)
    const cards = document.querySelectorAll('.deck .card')
    expect(cards[0]).not.toHaveAttribute('inert')
    expect(cards[1]).toHaveAttribute('inert')
  })

  it('chapterIndex wraps round the year', () => {
    const items = [{ month: null }, { month: 2 }, { month: 8 }]
    expect(chapterIndex(items, 0)).toBe(2) // Jan is still in the September chapter
    expect(chapterIndex(items, 2)).toBe(1)
    expect(chapterIndex(items, 9)).toBe(2)
  })
})
