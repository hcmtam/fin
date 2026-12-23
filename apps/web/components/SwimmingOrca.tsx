'use client'
import { gsap } from 'gsap'
import { useEffect, useRef } from 'react'
import { orcaShape, type OrcaShape } from '@/lib/orcaShape'

/** The body flexes between two bends, through this many drawn steps. */
const STEPS = 32
const [REST, FLEX] = [34, 16]
const swim = (calf: boolean) => Array.from({ length: STEPS + 1 }, (_, i) => orcaShape(REST - FLEX + (2 * FLEX * i) / STEPS, { calf }))
const ADULT = swim(false)
const CALF = swim(true)

const eyeAt = ({ eye }: OrcaShape) => `translate(${eye.cx} ${eye.cy}) rotate(${eye.rotate})`
const hatAt = ({ hat }: OrcaShape) => `translate(${hat.x} ${hat.y}) rotate(${hat.rotate}) scale(.82)`
const originOf = ({ tailOrigin: [x, y] }: OrcaShape) => `${x}px ${y}px`

/** An orca as an SVG group in a 58×30 box, its body flexing and its tail kicking unless still. */
export function SwimmingOrca({ calf = false, hat, still }: { calf?: boolean; hat: boolean; still: boolean }) {
  const ref = useRef<SVGGElement>(null)
  const rest = (calf ? CALF : ADULT)[STEPS / 2]!

  useEffect(() => {
    const g = ref.current
    if (still || !g) return
    const frames = calf ? CALF : ADULT
    const paths = Array.from(g.querySelectorAll<SVGPathElement>('[data-part]'))
    const tail = g.querySelector<SVGGElement>('.tail')!
    const eye = g.querySelector('.eye')!
    const head = g.querySelector('.head')!
    let shown = -1
    const show = (i: number) => {
      if (i === shown) return
      shown = i
      const s = frames[i]!
      paths.forEach((p, k) => p.setAttribute('d', s.parts[k]!.d))
      tail.style.transformOrigin = originOf(s)
      eye.setAttribute('transform', eyeAt(s))
      head.setAttribute('transform', hatAt(s))
    }
    const tick = (time: number) => show(Math.round(((1 + Math.sin(time / (calf ? 0.38 : 0.6))) / 2) * STEPS))
    gsap.ticker.add(tick)
    return () => {
      gsap.ticker.remove(tick)
      show(STEPS / 2)
    }
  }, [calf, still])

  return (
    <g ref={ref} className={`orca${calf ? ' calf' : ''}${still ? ' still' : ''}`}>
      {rest.parts.map((p, i) => {
        const path = <path key={i} data-part={i} d={p.d} fill={p.fill} opacity={p.opacity} />
        return p.tail ? (
          <g key={i} className="tail" style={{ transformOrigin: originOf(rest) }}>
            {path}
          </g>
        ) : (
          path
        )
      })}
      <ellipse className="eye" rx={rest.eye.rx} ry={rest.eye.ry} fill="#f4f6f8" transform={eyeAt(rest)} />
      <g className="head" transform={hatAt(rest)}>
        <g className={`hat${hat ? ' on' : ''}`}>
          <path d="M-5 0C-4.6 -5 -3 -8.6 -8.4 -7.2C-5.4 -12.4 3.6 -11.6 5 0Z" fill="#dc2430" />
          <path d="M-3.4 -1C-3 -5 -2.6 -7.6 -6 -7.7C-1.6 -8.6 -1.6 -4.6 -2 -1Z" fill="#a8121c" />
          <rect x="-6" y="-1.7" width="12" height="3.2" rx="1.6" fill="#fff" />
          <circle cx="-8.6" cy="-6.4" r="2" fill="#fff" />
        </g>
      </g>
    </g>
  )
}
