import { describe, expect, it } from 'vitest'
import { orcaShape } from './orcaShape'

describe('orcaShape', () => {
  it('draws the straight orca at curve 0', () => {
    const s = orcaShape(0)
    expect(s.parts[1]!.d).toBe('M13 15 C17 9 28 7 40 8.5 C49 9.5 55 12 56.5 15 C55 18.5 49 21 40 21.5 C28 22.5 18 20.5 13 15 Z')
    expect(s.eye).toMatchObject({ cx: 46, cy: 11.6, rotate: -8 })
    expect(s.tailOrigin).toEqual([14, 15])
  })

  it('curls nose and tail down when bent, keeping the middle in place', () => {
    const s = orcaShape(80)
    expect(s.parts[1]!.d).not.toContain('C55 18.5 49 21 40 21.5') // the body is no longer straight
    expect(s.tailOrigin[1]).toBeGreaterThan(15) // the tail root drops toward the centre
    expect(s.eye.cy).toBeGreaterThan(11.6)
    expect(s.eye.rotate).toBeGreaterThan(-8) // the eye turns with the head
  })

  it('keeps curve within 0–100', () => {
    expect(orcaShape(-20)).toEqual(orcaShape(0))
    expect(orcaShape(400)).toEqual(orcaShape(100))
  })
})
