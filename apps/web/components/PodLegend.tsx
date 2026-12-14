'use client'
import type { CSSProperties } from 'react'
import type { Group } from '@/lib/sources'
import { EyeIcon, EyeOffIcon, OrcaGlyph } from './icons'

export type PodLegendProps = {
  /** the shown source's groups, colours already resolved */
  groups: Group[]
  /** group ids switched off */
  hidden: string[]
  /** the eye: show or hide the group */
  onToggle: (id: string) => void
  /** the name or icon: bring the group's data into view */
  onFocus: (id: string) => void
  /** faded out while the subscription picker is still moving */
  waiting?: boolean
}

export function PodLegend({ groups, hidden, onToggle, onFocus, waiting = false }: PodLegendProps) {
  if (groups.length === 0) return null
  return (
    <div className={`pods${waiting ? ' wait' : ''}`} role="group" aria-label="Pods">
      {groups.map((g) => {
        const on = !hidden.includes(g.id)
        return (
          <div key={g.id} className={`pod${on ? '' : ' off'}`}>
            <button type="button" className="go" title={`Show ${g.name} on the map`} onClick={() => onFocus(g.id)}>
              <span className="orca" style={{ '--c': g.color } as CSSProperties} aria-hidden="true">
                <OrcaGlyph />
              </span>
              <span className="txt">
                <span className="name">{g.name}</span>
                <span className="fam">{g.family}</span>
              </span>
            </button>
            <button
              type="button"
              className="eye"
              aria-label={`${on ? 'Hide' : 'Show'} ${g.name}`}
              title={`${on ? 'Hide' : 'Show'} ${g.name}`}
              aria-pressed={on}
              onClick={() => onToggle(g.id)}
            >
              {on ? <EyeIcon /> : <EyeOffIcon />}
            </button>
          </div>
        )
      })}
    </div>
  )
}
