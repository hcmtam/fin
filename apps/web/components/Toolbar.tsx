'use client'
import { yearsLabel } from '@/lib/yearFilter'
import { InfoIcon, LayerIcon, LogoIcon, PlayIcon } from './icons'

export type ToolbarProps = {
  onPlay: () => void
  /** opens the map theme picker */
  onThemes: () => void
  onInfo: () => void
  /** the theme picker is open */
  themesOpen?: boolean
  playing: boolean
  onBrand?: () => void
  /** the years shown on the map; no chip when null (a source with no data) */
  years?: number[] | null
  /** opens the Filter by year modal */
  onYears?: () => void
  /** the year filter is open */
  yearsOpen?: boolean
  /** dot colour beside the years: the shown source's */
  color?: string
}

export function Toolbar({
  onPlay,
  onThemes,
  onInfo,
  themesOpen = false,
  playing,
  onBrand,
  years = null,
  onYears,
  yearsOpen = false,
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
        <span className="name">Fin</span>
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
        {years && (
          <button
            type="button"
            className="chip"
            data-testid="year-chip"
            title="Filter by year"
            aria-haspopup="dialog"
            aria-expanded={yearsOpen}
            style={{ '--c': color } as React.CSSProperties}
            onClick={onYears}
          >
            <i />
            <span>{yearsLabel(years)}</span>
          </button>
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
