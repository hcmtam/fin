'use client'
import type { CSSProperties } from 'react'
import type { Group } from '@/lib/sources'
import { OrcaGlyph } from './icons'

export type PodLegendProps = {
  /** the shown source's groups, colours already resolved */
  groups: Group[]
  /** group ids switched off */
  hidden: string[]
  onToggle: (id: string) => void
  /** faded out while the subscription picker is still moving */
  waiting?: boolean
}

export function PodLegend({ groups, hidden, onToggle, waiting = false }: PodLegendProps) {
  if (groups.length === 0) return null
  return (
    <div className={`pods${waiting ? ' wait' : ''}`} role="group" aria-label="Pods">
      {groups.map((g) => {
        const on = !hidden.includes(g.id)
        return (
          <button
            key={g.id}
            type="button"
            className={`pod${on ? '' : ' off'}`}
            aria-pressed={on}
            title={`${on ? 'Hide' : 'Show'} ${g.name}`}
            onClick={() => onToggle(g.id)}
          >
            <span className="orca" style={{ '--c': g.color } as CSSProperties} aria-hidden="true">
              <OrcaGlyph />
            </span>
            <span className="txt">
              <span className="name">{g.name}</span>
              <span className="fam">{g.family}</span>
            </span>
          </button>
        )
      })}
    </div>
  )
}
