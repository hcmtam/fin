/**
 * The loading orca: a side-view orca facing right in a 58×30 box, bent along a circle below it so
 * nose and tail curl toward the middle of its swim circle. From the approved preview
 * (docs/preview/loading-orca.html).
 */

export type OrcaPart = { d: string; fill: string; opacity?: number; tail?: boolean }
export type OrcaEye = { cx: number; cy: number; rx: number; ry: number; rotate: number }
export type OrcaShape = { parts: OrcaPart[]; eye: OrcaEye; tailOrigin: [number, number] }

const INK = '#0b0d10'
const WHITE = '#f4f6f8'
const PARTS: OrcaPart[] = [
  { tail: true, d: 'M15 15 C10 14 6 10 2 6 C4 11 4 13 6 15 C4 17 4 19 2 24 C6 20 10 16 15 15 Z', fill: INK },
  { d: 'M13 15 C17 9 28 7 40 8.5 C49 9.5 55 12 56.5 15 C55 18.5 49 21 40 21.5 C28 22.5 18 20.5 13 15 Z', fill: INK },
  { d: 'M28 9 C29 4 31 1 33 0 C33 3 33.5 6 35 8.6 Z', fill: INK }, // dorsal fin
  { d: 'M22 18.6 C30 21.6 42 21.4 52 18 C46 22 34 23.6 22 18.6 Z', fill: WHITE }, // belly
  { d: 'M26 10.6 C29 9.8 32 9.8 34 10.4 C32 11.4 29 11.6 26 10.6 Z', fill: '#9aa3ad', opacity: 0.55 }, // saddle patch
  { d: 'M38 19.5 C39 22.5 37 25 34 26 C35 24 35.5 22 35 20 Z', fill: INK }, // flipper
]
const EYE: OrcaEye = { cx: 46, cy: 11.6, rx: 3.6, ry: 1.5, rotate: -8 }
const TAIL_ROOT: [number, number] = [14, 15] // where the flukes kick from
const MID = 29
const LENGTH = 44 // nose to flukes

const fix = (n: number) => Math.round(n * 100) / 100

/** The orca bent by `curve` (0 straight, 100 the whole body through 150°). */
export function orcaShape(curve: number): OrcaShape {
  const sweep = (Math.min(100, Math.max(0, curve)) / 100) * ((Math.PI * 5) / 6)
  const R = sweep < 1e-3 ? Infinity : LENGTH / sweep
  const turn = (x: number) => (R === Infinity ? 0 : (x - MID) / R)
  const pt = (x: number, y: number): [number, number] => {
    if (R === Infinity) return [x, y]
    const a = turn(x)
    const rad = R + (15 - y)
    return [fix(MID + rad * Math.sin(a)), fix(15 + R - rad * Math.cos(a))]
  }
  const parts = PARTS.map((p) => ({ ...p, d: p.d.replace(/(-?[\d.]+) (-?[\d.]+)/g, (_, x, y) => pt(+x, +y).join(' ')) }))
  const [cx, cy] = pt(EYE.cx, EYE.cy)
  const eye = { ...EYE, cx, cy, rotate: fix(EYE.rotate + (turn(EYE.cx) * 180) / Math.PI) }
  return { parts, eye, tailOrigin: pt(...TAIL_ROOT) }
}
