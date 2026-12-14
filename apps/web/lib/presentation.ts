/** How a source is drawn on the map. Any mix can show together; at least one stays on. */
export type Style = 'path' | 'heat' | 'dots'

export const STYLES: { id: Style; name: string }[] = [
  { id: 'path', name: 'Path' },
  { id: 'heat', name: 'Heat map' },
  { id: 'dots', name: 'Dots' },
]

/** Starting styles per source: the illustrative story as a path, the sighting feeds as dots. */
export const DEFAULT_STYLES: Record<string, Style[]> = {
  mock: ['path'],
  gbif: ['dots'],
  obis: ['dots'],
}
export const stylesFor = (all: Record<string, Style[]>, source: string): Style[] => all[source] ?? DEFAULT_STYLES[source] ?? ['dots']

/** Turn one style on or off. Switching off the last one is refused. Keeps the STYLES order. */
export function toggleStyle(on: Style[], s: Style): { next: Style[]; refused: boolean } {
  if (on.includes(s)) {
    if (on.length === 1) return { next: on, refused: true }
    return { next: on.filter((x) => x !== s), refused: false }
  }
  return { next: STYLES.map((x) => x.id).filter((x) => x === s || on.includes(x)), refused: false }
}
