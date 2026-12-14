import { describe, expect, it } from 'vitest'
import { STYLES, stylesFor, toggleStyle } from './presentation'

describe('presentation styles', () => {
  it('offers Path, Heat map and Dots', () => {
    expect(STYLES.map((s) => s.name)).toEqual(['Path', 'Heat map', 'Dots'])
  })

  it('starts the illustrative data as a path and GBIF as dots', () => {
    expect(stylesFor({}, 'mock')).toEqual(['path'])
    expect(stylesFor({}, 'gbif')).toEqual(['dots'])
  })

  it("uses a source's own choice once made", () => {
    expect(stylesFor({ gbif: ['heat', 'dots'] }, 'gbif')).toEqual(['heat', 'dots'])
  })

  it('turns styles on and off, in a fixed order, so all three can show together', () => {
    expect(toggleStyle(['dots'], 'path')).toEqual({ next: ['path', 'dots'], refused: false })
    expect(toggleStyle(['path', 'dots'], 'heat')).toEqual({ next: ['path', 'heat', 'dots'], refused: false })
    expect(toggleStyle(['path', 'heat', 'dots'], 'heat')).toEqual({ next: ['path', 'dots'], refused: false })
  })

  it('refuses to switch off the last style', () => {
    expect(toggleStyle(['path'], 'path')).toEqual({ next: ['path'], refused: true })
  })
})
