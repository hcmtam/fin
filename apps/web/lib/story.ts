import raw from '../content/story.json'
import { dataMode, type DataMode } from './dataMode'

/** A source a card is based on: exactly one 'primary', then any others it also draws on. */
export type Credit = { role: 'primary' | 'also'; publisher: string; title: string; authors: string; year: number; url: string }
/** A free-licence photo, with the credit its licence asks for. */
export type CardImage = { src: string; alt: string; credit: string; license: string; page: string }
/** One tab of a card; a chart tab also draws the story's month series. */
export type CardTab = { id: string; label: string; body: string; chart?: boolean }
/**
 * One version of one story card, in the shape the admin editor will store (see
 * docs/superpowers/specs/2026-12-06-story-cards-design.md). The app shows month cards only.
 */
export type StoryCard = {
  id: string
  version: number
  status: string
  updatedAt: string
  period: { kind: 'month'; month: number; season: string; year: number | null }
  title: string
  subtitle: string
  sourceLabel: string
  credits: Credit[]
  image: CardImage | null
  tabs: CardTab[]
}
/** Twelve monthly values for a card's chart, Jan first. */
export type Series = { name: string; values: number[]; caption: string }
/** mockNote: About-the-data text on the illustrative source, kept only in dev builds (lib/dataMode). */
export type Story = {
  title: string
  intro: string
  dataNote: string
  mockNote?: string
  attribution: string
  series: Record<string, Series>
  cards: StoryCard[]
}

const fail = (reason: string): never => {
  throw new Error(`Invalid story content: ${reason}`)
}

const obj = (v: unknown, name: string): Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : fail(`${name} must be an object`)

const text = (v: unknown, name: string): string =>
  typeof v === 'string' && v.trim() !== '' ? v : fail(`${name} must be a non-empty string`)

const int = (v: unknown, name: string): number =>
  typeof v === 'number' && Number.isInteger(v) ? v : fail(`${name} must be an integer`)

const list = (v: unknown, name: string): unknown[] =>
  Array.isArray(v) && v.length > 0 ? v : fail(`${name} must be a non-empty array`)

function parseCredit(v: unknown, name: string): Credit {
  const c = obj(v, name)
  if (c.role !== 'primary' && c.role !== 'also') return fail(`${name} role must be "primary" or "also"`)
  return {
    role: c.role,
    publisher: text(c.publisher, `${name} publisher`),
    title: text(c.title, `${name} title`),
    authors: text(c.authors, `${name} authors`),
    year: int(c.year, `${name} year`),
    url: text(c.url, `${name} url`),
  }
}

function parseImage(v: unknown, name: string): CardImage | null {
  if (v === null) return null
  const i = obj(v, name)
  return {
    src: text(i.src, `${name} src`),
    alt: text(i.alt, `${name} alt`),
    credit: text(i.credit, `${name} credit`),
    license: text(i.license, `${name} license`),
    page: text(i.page, `${name} page`),
  }
}

function parseTab(v: unknown, name: string): CardTab {
  const t = obj(v, name)
  return {
    id: text(t.id, `${name} id`),
    label: text(t.label, `${name} label`),
    body: text(t.body, `${name} body`),
    ...(t.chart === true ? { chart: true } : {}),
  }
}

function parseCard(v: unknown, i: number): StoryCard {
  const name = `card ${i}`
  const c = obj(v, name)
  const p = obj(c.period, `${name} period`)
  if (p.kind !== 'month') return fail(`${name} must be a month card`)
  const month = p.month
  if (typeof month !== 'number' || !Number.isInteger(month) || month < 0 || month > 11)
    return fail(`${name} month must be an integer 0-11`)
  const credits = list(c.credits, `${name} credits`).map((x, j) => parseCredit(x, `${name} credit ${j}`))
  if (credits.filter((x) => x.role === 'primary').length !== 1) return fail(`${name} needs exactly one primary credit`)
  return {
    id: text(c.id, `${name} id`),
    version: int(c.version, `${name} version`),
    status: text(c.status, `${name} status`),
    updatedAt: text(c.updatedAt, `${name} updatedAt`),
    period: { kind: 'month', month, season: text(p.season, `${name} season`), year: p.year == null ? null : int(p.year, `${name} year`) },
    title: text(c.title, `${name} title`),
    subtitle: text(c.subtitle, `${name} subtitle`),
    sourceLabel: text(c.sourceLabel, `${name} sourceLabel`),
    credits,
    image: parseImage(c.image ?? null, `${name} image`),
    tabs: list(c.tabs, `${name} tabs`).map((x, j) => parseTab(x, `${name} tab ${j}`)),
  }
}

function parseSeries(v: unknown, name: string): Series {
  const s = obj(v, name)
  const values = s.values
  if (!Array.isArray(values) || values.length !== 12 || !values.every((n) => typeof n === 'number' && n >= 0))
    return fail(`${name} values must be 12 numbers`)
  return { name: text(s.name, `${name} name`), values, caption: text(s.caption, `${name} caption`) }
}

/** Validates raw JSON into a Story; cards come back sorted by month. */
export function parseStory(input: unknown): Story {
  if (typeof input !== 'object' || input === null) return fail('expected an object')
  const o = input as Record<string, unknown>
  if (!Array.isArray(o.cards)) return fail('cards must be an array')
  if (o.cards.length === 0) return fail('cards must not be empty')
  const cards = o.cards.map(parseCard)
  const seen = new Set<number>()
  for (const c of cards) {
    if (seen.has(c.period.month)) return fail(`duplicate card month ${c.period.month}`)
    seen.add(c.period.month)
  }
  const series = Object.fromEntries(Object.entries(obj(o.series ?? {}, 'series')).map(([k, v]) => [k, parseSeries(v, `series ${k}`)]))
  return {
    title: text(o.title, 'title'),
    intro: text(o.intro, 'intro'),
    dataNote: text(o.dataNote, 'dataNote'),
    ...(o.mockNote === undefined ? {} : { mockNote: text(o.mockNote, 'mockNote') }),
    attribution: text(o.attribution, 'attribution'),
    series,
    cards: cards.sort((a, b) => a.period.month - b.period.month),
  }
}

/** The story for this build's data mode: a real build drops the note on the illustrative source. */
export async function getStory(mode: DataMode = dataMode()): Promise<Story> {
  const { mockNote, ...story } = parseStory(raw)
  return mode === 'dev' && mockNote ? { ...story, mockNote } : story
}

/** Every distinct source and photo the cards credit, for the About-the-data dialog. */
export function creditsOf(cards: StoryCard[]): { sources: Credit[]; photos: { month: number; image: CardImage }[] } {
  const byUrl = new Map<string, Credit>()
  for (const c of cards) for (const s of c.credits) if (!byUrl.has(s.url)) byUrl.set(s.url, s)
  const photos = cards.flatMap((c) => (c.image ? [{ month: c.period.month, image: c.image }] : []))
  return { sources: [...byUrl.values()], photos }
}
