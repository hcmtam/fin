import { beforeEach, describe, expect, it } from 'vitest'
import { PODS_COLORS_KEY, loadPodColors, resetPodColors, savePodColor } from './podColors'
import { POD_COLORS } from './year'

describe('loadPodColors', () => {
  beforeEach(() => localStorage.clear())

  it('falls back to the defaults when nothing is saved', () => {
    expect(loadPodColors()).toEqual(POD_COLORS)
  })

  it('uses saved colours over the defaults', () => {
    localStorage.setItem(PODS_COLORS_KEY, JSON.stringify({ L: '#33ccaa' }))
    expect(loadPodColors()).toEqual({ ...POD_COLORS, L: '#33ccaa' })
  })

  it('ignores values that are not hex colours, and unknown pods', () => {
    localStorage.setItem(PODS_COLORS_KEY, JSON.stringify({ J: 'red;}', K: 42, X: '#000000' }))
    expect(loadPodColors()).toEqual(POD_COLORS)
  })

  it('ignores unreadable JSON', () => {
    localStorage.setItem(PODS_COLORS_KEY, '{nope')
    expect(loadPodColors()).toEqual(POD_COLORS)
  })
})

describe('podColorsSnapshot', () => {
  beforeEach(() => localStorage.clear())
  it('returns the same object until the saved value changes', async () => {
    const { podColorsSnapshot } = await import('./podColors')
    const a = podColorsSnapshot()
    expect(podColorsSnapshot()).toBe(a)
    localStorage.setItem(PODS_COLORS_KEY, JSON.stringify({ J: '#00ff00' }))
    const b = podColorsSnapshot()
    expect(b).not.toBe(a)
    expect(b.J).toBe('#00ff00')
  })
})

describe('savePodColor', () => {
  beforeEach(() => localStorage.clear())
  it('saves one colour, ignores non-hex, and resets', () => {
    savePodColor('K', '#123456')
    savePodColor('L', 'blue')
    expect(loadPodColors()).toEqual({ ...POD_COLORS, K: '#123456' })
    resetPodColors()
    expect(loadPodColors()).toEqual(POD_COLORS)
  })
})
