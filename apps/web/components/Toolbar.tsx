'use client'
import { DotsIcon, InfoIcon, LayerIcon, LogoIcon, PlayIcon } from './icons'

export type ToolbarProps = {
  onPlay: () => void
  onToggleDots: () => void
  /** opens the map theme picker */
  onThemes: () => void
  onInfo: () => void
  dotsOn: boolean
  /** the theme picker is open */
  themesOpen?: boolean
  playing: boolean
  onBrand?: () => void
  /** the shown source's data years, as [first, last]; no chip when null */
  years?: [number, number] | null
  /** dot colour beside the years: the shown source's */
  color?: string
}

export const yearsLabel = ([a, b]: [number, number]) => (a === b ? String(a) : `${a}–${b}`)

export function Toolbar({
  onPlay,
  onToggleDots,
  onThemes,
  onInfo,
  dotsOn,
  themesOpen = false,
  playing,
  onBrand,
  years = null,
  color = '#fff',
}: ToolbarProps) {
  return (
    <header className="top">
      <div className="brand" role="button" tabIndex={0} title="Back to start"
        onClick={onBrand}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault()
            onBrand?.()
          }
        }}
      >
        <LogoIcon />
        <span className="name">Fin.</span>
      </div>
      <div className="centerbar">
        <button
          type="button"
          className={`bare${playing ? ' on' : ''}`}
          title="Play the year"
          aria-label="Play"
          aria-pressed={playing}
          onClick={onPlay}
        >
          <PlayIcon />
        </button>
        <button
          type="button"
          className={`bare${dotsOn ? ' on' : ''}`}
          title="Show sightings"
          aria-label="Sightings"
          aria-pressed={dotsOn}
          onClick={onToggleDots}
        >
          <DotsIcon />
        </button>
        {years && (
          <span className="chip" data-testid="year-chip" title="Years of the data shown" style={{ '--c': color } as React.CSSProperties}>
            <i />
            <span>{yearsLabel(years)}</span>
          </span>
        )}
        <button
          type="button"
          className="bare on"
          title="Map theme"
          aria-label="Map theme"
          aria-haspopup="dialog"
          aria-expanded={themesOpen}
          onClick={onThemes}
        >
          <LayerIcon />
        </button>
        <button type="button" className="bare" title="About the data" aria-label="About the data" onClick={onInfo}>
          <InfoIcon />
        </button>
      </div>
      <div className="sp" />
    </header>
  )
}
