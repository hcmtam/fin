import { beforeEach, describe, expect, it, vi } from 'vitest'
import { DEFAULT_THEME, MAP_THEME_KEY, THEMES, mapThemeSnapshot, setMapTheme, subscribeMapTheme, themeThumb } from './mapTheme'

describe('map themes', () => {
  beforeEach(() => localStorage.clear())

  it('lists the five themes in order, Alidade Smooth Dark first', () => {
    expect(THEMES.map((t) => t.name)).toEqual(['Alidade Smooth Dark', 'OSM Standard', 'OpenTopoMap', 'Alidade Smooth', 'Stamen Watercolor'])
    expect(DEFAULT_THEME.id).toBe('alidade_smooth_dark')
  })

  it('defaults to Alidade Smooth Dark, and for an unknown saved id', () => {
    expect(mapThemeSnapshot()).toBe(DEFAULT_THEME)
    localStorage.setItem(MAP_THEME_KEY, 'nope')
    expect(mapThemeSnapshot()).toBe(DEFAULT_THEME)
  })

  it('saves the choice and tells subscribers', () => {
    const fn = vi.fn()
    const off = subscribeMapTheme(fn)
    setMapTheme('osm')
    expect(fn).toHaveBeenCalled()
    expect(mapThemeSnapshot().name).toBe('OSM Standard')
    off()
  })

  it('makes a thumbnail tile over the Salish Sea', () => {
    expect(themeThumb(THEMES[1]!)).toBe('https://tile.openstreetmap.org/7/20/44.png')
  })
})
