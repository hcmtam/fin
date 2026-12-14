'use client'
import { orcaShape } from '@/lib/orcaShape'

const ORCA = orcaShape(80)

/**
 * The loading mask: blurs and dims the whole app while a subscription is fetching, with an orca
 * swimming anticlockwise in the middle. Always rendered, so it can fade in and out.
 */
export function LoadingOrca({ on }: { on: boolean }) {
  const { parts, eye, tailOrigin } = ORCA
  return (
    <div className={`loading${on ? ' on' : ''}`} role="status" aria-label="Loading" aria-hidden={!on} inert={!on}>
      <div className="swim">
        <div className="wake" />
        <div className="arm">
          <div className="swimmer">
            <svg viewBox="0 0 58 30" aria-hidden="true">
              {parts.map((p, i) =>
                p.tail ? (
                  <g key={i} className="tail" style={{ transformOrigin: `${tailOrigin[0]}px ${tailOrigin[1]}px` }}>
                    <path d={p.d} fill={p.fill} />
                  </g>
                ) : (
                  <path key={i} d={p.d} fill={p.fill} opacity={p.opacity} />
                ),
              )}
              <ellipse cx={eye.cx} cy={eye.cy} rx={eye.rx} ry={eye.ry} fill="#f4f6f8" transform={`rotate(${eye.rotate} ${eye.cx} ${eye.cy})`} />
            </svg>
          </div>
        </div>
        <div className="msg">
          Loading<i>.</i>
          <i>.</i>
          <i>.</i>
        </div>
      </div>
    </div>
  )
}
