import { beforeEach, describe, expect, it, test, vi } from 'vitest'
import {
  DEFAULT_STYLE_COLORS,
  HEAT_PRESETS,
  HEAT_STEPS,
  STYLE_COLORS_KEY,
  heatStops,
  loadStyleColors,
  resetStyleColors,
  saveStyleColors,
  styleColorsSnapshot,
  subscribeStyleColors,
} from './styleColors'
import { SEASONS } from './year'

describe('style colours', () => {
  beforeEach(() => localStorage.clear())

  it('defaults to the blue heat map and the season dot colours', () => {
    expect(loadStyleColors()).toEqual({ heat: HEAT_PRESETS.Blues, dots: SEASONS.map((s) => s.color) })
  })

  it('keeps fixed opacities on the heat colours, empty cell faintest', () => {
    expect(heatStops(HEAT_PRESETS.Blues!)).toEqual([
      'rgba(23,52,97,0.35)', 'rgba(30,90,170,0.6)', 'rgba(56,139,253,0.8)', 'rgba(121,192,255,0.92)', '#e3f2ff',
    ])
  })

  it('uses saved colours over the defaults and ignores bad values', () => {
    localStorage.setItem(STYLE_COLORS_KEY, JSON.stringify({ heat: { mid: '#ff0000', top: 'red' }, dots: ['#000000', 5] }))
    const c = loadStyleColors()
    expect(c.heat.mid).toBe('#ff0000')
    expect(c.heat.top).toBe(DEFAULT_STYLE_COLORS.heat.top)
    expect(c.dots[0]).toBe('#000000')
    expect(c.dots[1]).toBe(DEFAULT_STYLE_COLORS.dots[1])
  })

  it('saves, tells subscribers, and resets', () => {
    const fn = vi.fn()
    const off = subscribeStyleColors(fn)
    saveStyleColors({ ...DEFAULT_STYLE_COLORS, heat: HEAT_PRESETS.Magma! })
    expect(fn).toHaveBeenCalledTimes(1)
    expect(styleColorsSnapshot().heat).toEqual(HEAT_PRESETS.Magma)
    resetStyleColors()
    expect(styleColorsSnapshot()).toEqual(DEFAULT_STYLE_COLORS)
    off()
  })
})

// Colour-blind check: each heat preset must get lighter step by step, so its order reads from
// lightness alone, with or without colour vision (deuteranopia is simulated with Machado 2009).
describe('heat presets read without colour', () => {
  const lin = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
  const rgb = (hex: string) => [1, 3, 5].map((i) => lin(parseInt(hex.slice(i, i + 2), 16) / 255))
  const DEUTAN = [
    [0.367322, 0.860646, -0.227968],
    [0.280085, 0.672501, 0.047413],
    [-0.01182, 0.04294, 0.968881],
  ]
  const deutan = (c: number[]) => DEUTAN.map((row) => Math.max(0, row.reduce((s, k, j) => s + k * c[j]!, 0)))
  const lightness = ([r, g, b]: number[]) => {
    const y = 0.2126 * r! + 0.7152 * g! + 0.0722 * b!
    return y > 0.008856 ? 116 * Math.cbrt(y) - 16 : 903.3 * y
  }
  for (const [name, heat] of Object.entries(HEAT_PRESETS)) {
    test(name, () => {
      for (const see of [(c: number[]) => c, deutan]) {
        const L = HEAT_STEPS.map((k) => lightness(see(rgb(heat[k]))))
        for (let i = 1; i < L.length; i++) expect(L[i]! - L[i - 1]!).toBeGreaterThan(8)
      }
    })
  }
})
