import { expect, test } from 'vitest'
import { creditsOf, getStory, parseStory } from './story'

const credit = { role: 'primary', publisher: 'P', title: 'T', authors: 'A', year: 2021, url: 'https://x.test/a' }
const cardAt = (month: number, extra: Record<string, unknown> = {}) => ({
  id: `month-${month}`,
  version: 1,
  status: 'draft',
  updatedAt: '2026-12-06',
  period: { kind: 'month', month, season: 'winter', year: null },
  title: 'Title',
  subtitle: 'Sub',
  sourceLabel: 'Based on NOAA Fisheries',
  credits: [credit],
  image: null,
  tabs: [{ id: 'orcas', label: 'The orcas', body: 'Body' }],
  ...extra,
})
const series = { name: 'S', values: Array.from({ length: 12 }, (_, i) => i), caption: 'C' }
const valid = {
  title: 't',
  intro: 'i',
  dataNote: 'd',
  attribution: 'a',
  series: { srkwDays: series },
  cards: [cardAt(0)],
}

test('getStory returns one card per month, in order, each opening on the orcas tab', async () => {
  const s = await getStory()
  expect(s.cards.map((c) => c.period.month)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11])
  expect(s.cards[5]!.title).toBe('June: Waiting on the Fraser')
  for (const c of s.cards) {
    expect(c.tabs[0]!.label).toBe('The orcas')
    expect(c.credits.filter((x) => x.role === 'primary')).toHaveLength(1)
  }
  expect(s.series.srkwDays!.values).toHaveLength(12)
})

test('no card carries an editorial note meant for the draft', async () => {
  expect(JSON.stringify((await getStory()).cards)).not.toMatch(/Draft note/)
})

test('parseStory sorts cards by month', () => {
  const s = parseStory({ ...valid, cards: [cardAt(5), cardAt(1)] })
  expect(s.cards.map((c) => c.period.month)).toEqual([1, 5])
})

test('parseStory keeps a photo and a chart tab', () => {
  const image = { src: 'https://x.test/i.jpg', alt: 'An orca', credit: 'NOAA', license: 'Public domain', page: 'https://x.test/p' }
  const tabs = [{ id: 'see', label: 'See it', body: 'B', chart: true }]
  const s = parseStory({ ...valid, cards: [cardAt(0, { image, tabs })] })
  expect(s.cards[0]!.image).toEqual(image)
  expect(s.cards[0]!.tabs[0]!.chart).toBe(true)
})

test('parseStory rejects month out of range', () => {
  expect(() => parseStory({ ...valid, cards: [cardAt(12)] })).toThrow(/Invalid story content/)
})

test('parseStory rejects fractional month', () => {
  expect(() => parseStory({ ...valid, cards: [cardAt(1.5)] })).toThrow(/Invalid story content/)
})

test('parseStory rejects duplicate months', () => {
  expect(() => parseStory({ ...valid, cards: [cardAt(3), cardAt(3)] })).toThrow(/duplicate card month 3/)
})

test('parseStory rejects a card that is not a month card', () => {
  const season = cardAt(0, { period: { kind: 'season', month: null, season: 'winter', year: null } })
  expect(() => parseStory({ ...valid, cards: [season] })).toThrow(/Invalid story content/)
})

test('parseStory rejects a card without tabs or without a primary credit', () => {
  expect(() => parseStory({ ...valid, cards: [cardAt(0, { tabs: [] })] })).toThrow(/tabs/)
  expect(() => parseStory({ ...valid, cards: [cardAt(0, { credits: [{ ...credit, role: 'also' }] })] })).toThrow(/primary/)
})

test('parseStory rejects a photo with no credit', () => {
  const image = { src: 'https://x.test/i.jpg', alt: 'a', license: 'CC0', page: 'https://x.test/p' }
  expect(() => parseStory({ ...valid, cards: [cardAt(0, { image })] })).toThrow(/credit/)
})

test('parseStory rejects a chart series without 12 months', () => {
  expect(() => parseStory({ ...valid, series: { s: { ...series, values: [1, 2] } } })).toThrow(/12/)
})

test('parseStory rejects missing title', () => {
  const rest: Partial<typeof valid> = { ...valid }
  delete rest.title
  expect(() => parseStory(rest)).toThrow(/Invalid story content/)
})

test('parseStory rejects empty cards', () => {
  expect(() => parseStory({ ...valid, cards: [] })).toThrow('Invalid story content: cards must not be empty')
})

test('parseStory rejects whitespace-only title', () => {
  expect(() => parseStory({ ...valid, title: '   ' })).toThrow(/Invalid story content/)
})

test('parseStory rejects non-object input', () => {
  expect(() => parseStory(null)).toThrow(/Invalid story content/)
  expect(() => parseStory('story')).toThrow(/Invalid story content/)
})

test('a real build leaves out the note on the illustrative data; a dev build keeps it', async () => {
  const real = await getStory('real')
  expect(real.mockNote).toBeUndefined()
  expect(JSON.stringify(real)).not.toMatch(/Illustrative/)
  expect((await getStory('dev')).mockNote).toMatch(/^Illustrative shows mock/)
})

test('creditsOf lists each source once and every photo with its month', () => {
  const image = { src: 'https://x.test/i.jpg', alt: 'a', credit: 'NOAA', license: 'CC0', page: 'https://x.test/p' }
  const other = { ...credit, role: 'also', url: 'https://x.test/b' }
  const { cards } = parseStory({ ...valid, cards: [cardAt(0, { credits: [credit, other] }), cardAt(4, { image })] })
  const { sources, photos } = creditsOf(cards)
  expect(sources.map((s) => s.url)).toEqual(['https://x.test/a', 'https://x.test/b'])
  expect(photos).toEqual([{ month: 4, image }])
})

test('parseStory rejects an empty mockNote', () => {
  expect(() => parseStory({ ...valid, mockNote: ' ' })).toThrow(/mockNote/)
})
