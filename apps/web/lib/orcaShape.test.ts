import { describe, expect, it } from 'vitest'
import { orcaShape } from './orcaShape'

describe('orcaShape', () => {
  it('draws the straight orca at curve 0', () => {
    const s = orcaShape(0)
    expect(s.parts[1]!.d).toBe('M13 15 C17 9 28 7 40 8.5 C48 9.5 56.4 11.4 56.4 15 C56.4 18.4 49 20.75 40 21.5 C28 22.5 18 20.5 13 15 Z')
    expect(s.eye).toMatchObject({ cx: 46, cy: 11.6, rotate: -8 })
    expect(s.tailOrigin).toEqual([14, 15])
  })

  it('curls nose and tail down when bent, keeping the middle in place', () => {
    const s = orcaShape(80)
    expect(s.parts[1]!.d).not.toContain('C56.4 18.4 49 20.75 40 21.5') // the body is no longer straight
    expect(s.tailOrigin[1]).toBeGreaterThan(15) // the tail root drops toward the centre
    expect(s.eye.cy).toBeGreaterThan(11.6)
    expect(s.eye.rotate).toBeGreaterThan(-8) // the eye turns with the head
  })

  it('keeps curve within 0–100', () => {
    expect(orcaShape(-20)).toEqual(orcaShape(0))
    expect(orcaShape(400)).toEqual(orcaShape(100))
  })

  it('stays smooth when bent: no corner where two curves of the back or snout meet', () => {
    for (const curve of [20, 50, 80]) {
      const n = orcaShape(curve).parts[1]!.d.match(/-?[\d.]+/g)!.map(Number)
      const pts = Array.from({ length: n.length / 2 }, (_, i) => [n[2 * i]!, n[2 * i + 1]!] as const)
      // every third point is on the outline; its neighbours are the handles, which should line up
      for (let i = 3; i < pts.length - 1; i += 3) {
        const [a, p, b] = [pts[i - 1]!, pts[i]!, pts[i + 1]!]
        const into = Math.atan2(p[1] - a[1], p[0] - a[0])
        const out = Math.atan2(b[1] - p[1], b[0] - p[0])
        const turn = Math.abs(Math.atan2(Math.sin(out - into), Math.cos(out - into)))
        expect((turn * 180) / Math.PI).toBeLessThan(8)
      }
    }
  })

  it('gives the calf a lower fin and a bigger eye patch', () => {
    const [adult, calf] = [orcaShape(0), orcaShape(0, { calf: true })]
    expect(calf.parts[2]!.d).not.toBe(adult.parts[2]!.d)
    expect(calf.eye.rx).toBeGreaterThan(adult.eye.rx)
    expect(calf.parts[1]!.d).toBe(adult.parts[1]!.d)
  })

  it('keeps the hat on the head: it moves and tips with the body', () => {
    expect(orcaShape(0).hat).toEqual({ x: 43.6, y: 8.2, rotate: 9 })
    const bent = orcaShape(60).hat
    expect(bent.y).toBeGreaterThan(8.2)
    expect(bent.rotate).toBeGreaterThan(9)
  })
})
