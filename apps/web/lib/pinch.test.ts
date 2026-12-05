import { describe, expect, it } from 'vitest'
import { gesturePinchZoom, isPinch, wheelPinchZoom } from './pinch'

describe('pinch', () => {
  it('only a ctrl-wheel is a pinch; a plain wheel scrolls the story', () => {
    expect(isPinch({ ctrlKey: true })).toBe(true)
    expect(isPinch({ ctrlKey: false })).toBe(false)
  })

  it('spreading the fingers zooms in, pinching zooms out', () => {
    expect(wheelPinchZoom(7, { deltaY: -50, deltaMode: 0 })).toBeCloseTo(7.5)
    expect(wheelPinchZoom(7, { deltaY: 50, deltaMode: 0 })).toBeCloseTo(6.5)
  })

  it('counts line-mode deltas as 40px lines', () => {
    expect(wheelPinchZoom(7, { deltaY: -1, deltaMode: 1 })).toBeCloseTo(7.4)
  })

  it('Safari gesture scale doubles per zoom level', () => {
    expect(gesturePinchZoom(6, 2)).toBeCloseTo(7)
    expect(gesturePinchZoom(6, 0.5)).toBeCloseTo(5)
    expect(gesturePinchZoom(6, 0)).toBe(6)
  })
})
