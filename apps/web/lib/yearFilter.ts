/**
 * The years filter: the visitor picks any years inside the shown source's data range, by
 * clicking year bars, dragging a span slider or typing "2019, 2021–2023". Never empty.
 */

/** Every year from first to last. */
export const yearSpan = (first: number, last: number): number[] =>
  Array.from({ length: last - first + 1 }, (_, i) => first + i)

/** Years a real source starts on: its latest few, not its whole record (OBIS goes back decades). */
export const LATEST_YEARS = 5

/** The latest n years of a range, or all of it when it is shorter. */
export const latestYears = (first: number, last: number, n = LATEST_YEARS): number[] => yearSpan(Math.max(first, last - n + 1), last)

/** "2019–2026", or runs joined by commas: "2019, 2023" or "2019–2020, 2023". */
export function yearsLabel(years: number[]): string {
  const runs: [number, number][] = []
  for (const y of [...years].sort((a, b) => a - b)) {
    const last = runs[runs.length - 1]
    if (last && y === last[1] + 1) last[1] = y
    else if (!last || y !== last[1]) runs.push([y, y])
  }
  return runs.map(([a, b]) => (a === b ? String(a) : `${a}–${b}`)).join(', ')
}

/** Add or remove one year; the last one stays. Sorted. */
export function toggleYear(picked: number[], y: number): number[] {
  if (picked.includes(y)) return picked.length > 1 ? picked.filter((x) => x !== y) : picked
  return [...picked, y].sort((a, b) => a - b)
}

/** "2019, 2021-2023" -> { years } or { error }. Years are 4 digits inside first..last. */
export function parseYears(text: string, first: number, last: number): { years: number[] } | { error: string } {
  const t = text.trim()
  if (!t) return { error: 'Enter at least one year.' }
  const years = new Set<number>()
  for (const raw of t.split(',')) {
    const part = raw.trim()
    if (!part) return { error: 'Remove the extra comma.' }
    const m = part.match(/^(\d{4})(?:\s*[-–]\s*(\d{4}))?$/)
    if (!m) return { error: 'Invalid format. Use years or year spans, e.g. 2019, 2021–2023.' }
    const a = Number(m[1])
    const b = m[2] ? Number(m[2]) : a
    if (a > b) return { error: `${a}–${b} runs backwards. Put the earlier year first.` }
    if (a < first || b > last) return { error: `The data covers ${first}–${last}. ${a < first ? a : b} is outside it.` }
    for (let y = a; y <= b; y++) years.add(y)
  }
  return { years: [...years].sort((a, b) => a - b) }
}

/** Sightings per year, for every year in first..last (0 where there are none). */
export function countByYear(ys: number[], first: number, last: number): Record<number, number> {
  const out: Record<number, number> = Object.fromEntries(yearSpan(first, last).map((y) => [y, 0]))
  for (const y of ys) if (y in out) out[y]!++
  return out
}
