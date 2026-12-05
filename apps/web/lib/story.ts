import raw from '../content/story.json'

export type Chapter = { month: number; heading: string; body: string }
export type Story = { title: string; intro: string; dataNote: string; attribution: string; chapters: Chapter[] }

const fail = (reason: string): never => {
  throw new Error(`Invalid story content: ${reason}`)
}

const text = (v: unknown, name: string): string =>
  typeof v === 'string' && v.trim() !== '' ? v : fail(`${name} must be a non-empty string`)

/** Validates raw JSON into a Story; chapters come back sorted by month. */
export function parseStory(input: unknown): Story {
  if (typeof input !== 'object' || input === null) return fail('expected an object')
  const o = input as Record<string, unknown>
  if (!Array.isArray(o.chapters)) return fail('chapters must be an array')
  if (o.chapters.length === 0) return fail('chapters must not be empty')
  const seen = new Set<number>()
  const chapters = o.chapters.map((c: unknown, i): Chapter => {
    const ch = (typeof c === 'object' && c !== null ? c : {}) as Record<string, unknown>
    const month = ch.month
    if (typeof month !== 'number' || !Number.isInteger(month) || month < 0 || month > 11)
      return fail(`chapter ${i} month must be an integer 0-11`)
    if (seen.has(month)) return fail(`duplicate chapter month ${month}`)
    seen.add(month)
    return { month, heading: text(ch.heading, `chapter ${i} heading`), body: text(ch.body, `chapter ${i} body`) }
  })
  return {
    title: text(o.title, 'title'),
    intro: text(o.intro, 'intro'),
    dataNote: text(o.dataNote, 'dataNote'),
    attribution: text(o.attribution, 'attribution'),
    chapters: chapters.sort((a, b) => a.month - b.month),
  }
}

export async function getStory(): Promise<Story> {
  return parseStory(raw)
}
