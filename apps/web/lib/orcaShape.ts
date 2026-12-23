/**
 * The app's orca (the loading mask and the seasons page): a side view facing right in a 58×30 box,
 * bent along a circle below it so nose and tail curl down. A calf has a lower fin and a bigger eye patch.
 */

export type OrcaPart = { d: string; fill: string; opacity?: number; tail?: boolean }
export type OrcaEye = { cx: number; cy: number; rx: number; ry: number; rotate: number }
/** hat: where a hat sits on the head, and how far it tips (degrees). */
export type OrcaShape = { parts: OrcaPart[]; eye: OrcaEye; tailOrigin: [number, number]; hat: { x: number; y: number; rotate: number } }

const INK = '#0b0d10'
const WHITE = '#f4f6f8'
const PARTS: OrcaPart[] = [
  { tail: true, d: 'M15 15 C10 14 6 10 2 6 C4 11 4 13 6 15 C4 17 4 19 2 24 C6 20 10 16 15 15 Z', fill: INK },
  { d: 'M13 15 C17 9 28 7 40 8.5 C48 9.5 56.4 11.4 56.4 15 C56.4 18.4 49 20.75 40 21.5 C28 22.5 18 20.5 13 15 Z', fill: INK },
  { d: 'M28 9 C29 4 31 1 33 0 C33 3 33.5 6 35 8.6 Z', fill: INK }, // dorsal fin
  { d: 'M22 18.6 C30 21.6 42 21.4 52 18 C46 22 34 23.6 22 18.6 Z', fill: WHITE }, // belly
  { d: 'M26 10.6 C29 9.8 32 9.8 34 10.4 C32 11.4 29 11.6 26 10.6 Z', fill: '#9aa3ad', opacity: 0.55 }, // saddle patch
  { d: 'M38 19.5 C39 22.5 37 25 34 26 C35 24 35.5 22 35 20 Z', fill: INK }, // flipper
]
const CALF_FIN = 'M28 9 C29 6 30.6 4 32.6 3.2 C32.6 5.4 33.5 7 35 8.6 Z'
const EYE: OrcaEye = { cx: 46, cy: 11.6, rx: 3.6, ry: 1.5, rotate: -8 }
const HAT = { x: 43.6, y: 8.2, rotate: 9 }
const TAIL_ROOT: [number, number] = [14, 15] // where the flukes kick from
const MID = 29
const LENGTH = 44 // nose to flukes

const fix = (n: number) => Math.round(n * 100) / 100

type Pt = [number, number]
const between = (a: Pt, b: Pt, t: number): Pt => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]

/** The same outline with every curve cut into six, so bending its points keeps it smooth. */
function split(d: string): string {
  const n = d.match(/-?[\d.]+/g)!.map(Number)
  const at = (i: number): Pt => [n[i]!, n[i + 1]!]
  let from = at(0)
  let out = `M${from.join(' ')}`
  for (let i = 2; i < n.length; i += 6) {
    let q: [Pt, Pt, Pt, Pt] = [from, at(i), at(i + 2), at(i + 4)]
    from = q[3]
    for (let left = 6; left > 0; left--) {
      const t = 1 / left
      const [a, b, c] = [between(q[0], q[1], t), between(q[1], q[2], t), between(q[2], q[3], t)]
      const [e, f] = [between(a, b, t), between(b, c, t)]
      const mid = between(e, f, t)
      out += ` C${[a, e, mid].map((p) => p.map((v) => v.toFixed(3)).join(' ')).join(' ')}`
      q = [mid, f, c, q[3]]
    }
  }
  return `${out} Z`
}

const ADULT_PARTS = PARTS
const CALF_PARTS = PARTS.map((p, i) => (i === 2 ? { ...p, d: CALF_FIN } : p))
const cut = (parts: OrcaPart[]) => parts.map((p) => ({ ...p, d: split(p.d) }))
const ADULT_CUT = cut(ADULT_PARTS)
const CALF_CUT = cut(CALF_PARTS)

/** The orca bent by `curve` (0 straight, 100 the whole body through 150°). */
export function orcaShape(curve: number, { calf = false }: { calf?: boolean } = {}): OrcaShape {
  const eyeBase = calf ? { ...EYE, rx: 4, ry: 1.9 } : EYE
  const sweep = (Math.min(100, Math.max(0, curve)) / 100) * ((Math.PI * 5) / 6)
  if (sweep < 1e-3) return { parts: calf ? CALF_PARTS : ADULT_PARTS, eye: eyeBase, tailOrigin: TAIL_ROOT, hat: HAT }
  const R = LENGTH / sweep
  const turn = (x: number) => (x - MID) / R
  const degrees = (x: number) => (turn(x) * 180) / Math.PI
  const pt = (x: number, y: number): Pt => {
    const a = turn(x)
    const rad = R + (15 - y)
    return [fix(MID + rad * Math.sin(a)), fix(15 + R - rad * Math.cos(a))]
  }
  const parts = (calf ? CALF_CUT : ADULT_CUT).map((p) => ({ ...p, d: p.d.replace(/(-?[\d.]+) (-?[\d.]+)/g, (_, x, y) => pt(+x, +y).join(' ')) }))
  const [cx, cy] = pt(EYE.cx, EYE.cy)
  const [x, y] = pt(HAT.x, HAT.y)
  return {
    parts,
    eye: { ...eyeBase, cx, cy, rotate: fix(EYE.rotate + degrees(EYE.cx)) },
    tailOrigin: pt(...TAIL_ROOT),
    hat: { x, y, rotate: fix(HAT.rotate + degrees(HAT.x)) },
  }
}
