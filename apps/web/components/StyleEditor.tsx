'use client'
import { useEffect, useRef } from 'react'
import { HEAT_NAMES, HEAT_PRESETS, HEAT_STEPS, heatGradient, type StyleColors } from '@/lib/styleColors'
import { SEASONS } from '@/lib/year'
import { DotsIcon, HeatIcon, PathIcon } from './icons'

export type EditTrack = { id: string; name: string; color: string }

export type StyleEditorProps = {
  open: boolean
  onClose: () => void
  /** the shown source's own tracks (its pods, or its one track); empty when it has no path data */
  tracks: EditTrack[]
  colors: StyleColors
  onColors: (next: StyleColors) => void
  onTrackColor: (id: string, color: string) => void
  onReset: () => void
}

/** One colour: a round swatch that opens the system colour picker, its name under it. */
function Swatch({ name, color, label, onPick }: { name: string; color: string; label: string; onPick: (c: string) => void }) {
  return (
    <label className="sw">
      <span className="dot" style={{ background: color }}>
        <input type="color" value={color} aria-label={label} onChange={(e) => onPick(e.target.value)} />
      </span>
      {name}
    </label>
  )
}

const same = (a: object, b: object) => JSON.stringify(a) === JSON.stringify(b)

/**
 * Edit Styles: a small panel over the side rail. Colours for the path (the shown source's own
 * tracks, so it always matches its data), the heat map grid and the dots; each change shows at once.
 */
export function StyleEditor({ open, onClose, tracks, colors, onColors, onTrackColor, onReset }: StyleEditorProps) {
  const ref = useRef<HTMLElement>(null)
  const returnTo = useRef<HTMLElement | null>(null)
  const live = useRef(onClose)
  useEffect(() => {
    live.current = onClose
  })

  useEffect(() => {
    if (!open) return
    returnTo.current = document.activeElement as HTMLElement | null
    const t = setTimeout(() => ref.current?.querySelector<HTMLElement>('.x')?.focus(), 60)
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && live.current()
    window.addEventListener('keydown', onKey)
    return () => {
      clearTimeout(t)
      window.removeEventListener('keydown', onKey)
      returnTo.current?.focus()
    }
  }, [open])

  return (
    <section ref={ref} className={`style-edit${open ? ' open' : ''}`} role="dialog" aria-labelledby="style-edit-h" aria-hidden={!open} inert={!open}>
      <header>
        <h2 id="style-edit-h">Edit Styles</h2>
        <button type="button" className="x" aria-label="Close" onClick={onClose}>
          ×
        </button>
      </header>

      <div className="sec">
        <h3>
          <PathIcon />
          Path
        </h3>
        {tracks.length ? (
          <div className="swatches">
            {tracks.map((t) => (
              <Swatch key={t.id} name={t.name} color={t.color} label={`${t.name} path colour`} onPick={(c) => onTrackColor(t.id, c)} />
            ))}
          </div>
        ) : (
          <p className="note">This subscription has no path data.</p>
        )}
      </div>

      <div className="sec">
        <h3>
          <HeatIcon />
          Heat map grid
        </h3>
        <div className="grad" style={{ background: heatGradient(colors.heat) }} />
        <div className="swatches">
          {HEAT_STEPS.map((k) => (
            <Swatch key={k} name={HEAT_NAMES[k]} color={colors.heat[k]} label={`Heat map, ${HEAT_NAMES[k]} colour`}
              onPick={(c) => onColors({ ...colors, heat: { ...colors.heat, [k]: c } })} />
          ))}
        </div>
        <div className="lbl">Presets</div>
        <div className="presets">
          {Object.entries(HEAT_PRESETS).map(([name, p]) => (
            <button key={name} type="button" title={name} aria-label={`${name} preset`} aria-pressed={same(p, colors.heat)}
              style={{ background: `linear-gradient(90deg, ${Object.values(p).join(', ')})` }}
              onClick={() => onColors({ ...colors, heat: { ...p } })} />
          ))}
        </div>
      </div>

      <div className="sec">
        <h3>
          <DotsIcon />
          Dots
        </h3>
        <div className="swatches">
          {SEASONS.map((s, i) => (
            <Swatch key={s.name} name={s.name} color={colors.dots[i]!} label={`${s.name} dots colour`}
              onPick={(c) => {
                const dots = [...colors.dots] as StyleColors['dots']
                dots[i] = c
                onColors({ ...colors, dots })
              }} />
          ))}
        </div>
      </div>

      <div className="foot">
        <button type="button" className="reset" onClick={onReset}>
          Reset to default
        </button>
      </div>
    </section>
  )
}
