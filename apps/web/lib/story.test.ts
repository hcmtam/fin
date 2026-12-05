import { expect, test } from 'vitest'
import { getStory, parseStory } from './story'

const valid = {
  title: 't',
  intro: 'i',
  dataNote: 'd',
  attribution: 'a',
  chapters: [{ month: 0, heading: 'h', body: 'b' }],
}

test('getStory returns 5 chapters sorted by month', async () => {
  const s = await getStory()
  expect(s.chapters).toHaveLength(5)
  expect(s.chapters.map((c) => c.month)).toEqual([0, 2, 5, 8, 11])
  expect(s.chapters[2].heading).toBe('Summer in Haro Strait')
  expect(s.title).toBeTruthy()
})

test('parseStory sorts chapters by month', () => {
  const s = parseStory({
    ...valid,
    chapters: [
      { month: 5, heading: 'h', body: 'b' },
      { month: 1, heading: 'h', body: 'b' },
    ],
  })
  expect(s.chapters.map((c) => c.month)).toEqual([1, 5])
})

test('parseStory rejects month out of range', () => {
  expect(() => parseStory({ ...valid, chapters: [{ month: 12, heading: 'h', body: 'b' }] })).toThrow(
    /Invalid story content/,
  )
})

test('parseStory rejects duplicate months', () => {
  const c = { month: 3, heading: 'h', body: 'b' }
  expect(() => parseStory({ ...valid, chapters: [c, c] })).toThrow(/Invalid story content/)
})

test('parseStory rejects missing title', () => {
  const rest: Partial<typeof valid> = { ...valid }
  delete rest.title
  expect(() => parseStory(rest)).toThrow(/Invalid story content/)
})

test('parseStory rejects empty chapters', () => {
  expect(() => parseStory({ ...valid, chapters: [] })).toThrow('Invalid story content: chapters must not be empty')
})

test('parseStory rejects whitespace-only title', () => {
  expect(() => parseStory({ ...valid, title: '   ' })).toThrow(/Invalid story content/)
})

test('parseStory rejects fractional month', () => {
  expect(() => parseStory({ ...valid, chapters: [{ month: 1.5, heading: 'h', body: 'b' }] })).toThrow(
    /Invalid story content/,
  )
})

test('parseStory rejects non-object input', () => {
  expect(() => parseStory(null)).toThrow(/Invalid story content/)
  expect(() => parseStory('story')).toThrow(/Invalid story content/)
})
