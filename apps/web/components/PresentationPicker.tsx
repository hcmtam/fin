'use client'
import { useEffect, useRef, useState } from 'react'
import { STYLES, toggleStyle, type Style } from '@/lib/presentation'
import { heatGradient, type HeatColors } from '@/lib/styleColors'
import { DotsIcon, EditIcon, HeatIcon, PathIcon } from './icons'

const ICON: Record<Style, () => React.JSX.Element> = { path: PathIcon, heat: HeatIcon, dots: DotsIcon }
const SHOW_FOR = 3000 // ms the message stays before it fades

export type PresentationPickerProps = {
  /** styles on for the shown source */
  styles: Style[]
  onChange: (styles: Style[]) => void
  /** the heat map's colours, for the key beside the rail */
  heat: HeatColors
  /** opens Edit Styles */
  onEdit?: () => void
  /** Edit Styles is open: it covers the rail, so the rail steps back */
  editing?: boolean
}

/**
 * The side rail, right edge below the toolbar: on/off toggles for how the shown source is drawn
 * (any mix shows together, one always stays on), then the pencil for Edit Styles. With the heat
 * map on, its colour key stands beside the rail.
 */
export function PresentationPicker({ styles, onChange, heat, onEdit, editing = false }: PresentationPickerProps) {
  const [warn, setWarn] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  useEffect(() => () => clearTimeout(timer.current), [])

  const toggle = (s: Style) => {
    const { next, refused } = toggleStyle(styles, s)
    if (!refused) return onChange(next)
    setWarn(true)
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setWarn(false), SHOW_FOR)
  }

  return (
    <div className={`present${editing ? ' editing' : ''}`} inert={editing}>
      {styles.includes('heat') && (
        <div className="heat-key" role="img" aria-label="Heat map colours: from no sightings to the most sightings">
          <span aria-hidden="true">Most</span>
          <div className="bar" style={{ background: heatGradient(heat, '0deg') }} />
          <span aria-hidden="true">None</span>
        </div>
      )}
      <div className="rail">
        <div className="seg" role="group" aria-label="Presentation">
          {STYLES.map(({ id, name }) => {
            const Icon = ICON[id]
            return (
              <button key={id} type="button" aria-pressed={styles.includes(id)} aria-label={name} title={name} onClick={() => toggle(id)}>
                <Icon />
              </button>
            )
          })}
        </div>
        <span className="div" aria-hidden="true" />
        <button type="button" className="edit" aria-label="Edit presentation style" title="Edit presentation style" aria-haspopup="dialog" aria-expanded={editing} onClick={onEdit}>
          <EditIcon />
        </button>
      </div>
      <div className={`err${warn ? ' show' : ''}`} role="alert">
        Please select at least one presentation style.
      </div>
    </div>
  )
}
