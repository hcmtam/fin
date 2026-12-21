'use client'
import { useEffect, useMemo, useRef } from 'react'
import { obisNote } from '@/lib/obis'
import { creditsOf, type Story } from '@/lib/story'
import { citeOf } from './StoryCardBody'

const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

/** About the data: the data notes and every source and photo the story cards credit. Escape or a click outside closes it. */
export function InfoDialog({ story, obisTaken, onClose }: { story: Story; obisTaken: Parameters<typeof obisNote>[0]; onClose: () => void }) {
  const credits = useMemo(() => creditsOf(story.cards), [story.cards])
  const close = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    close.current?.focus()
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  const note = obisNote(obisTaken)
  return (
    <div className="info-backdrop" onClick={onClose}>
      <div className="card info" role="dialog" aria-modal="true" aria-labelledby="fin-info-h" onClick={(e) => e.stopPropagation()}>
        <h2 id="fin-info-h">About the data</h2>
        <p>{story.dataNote}</p>
        {story.mockNote && <p>{story.mockNote}</p>}
        <p className="src">{story.attribution}</p>
        {note && <p className="src">{note}</p>}
        <h3>Story sources</h3>
        <ul>
          {credits.sources.map((s) => (
            <li key={s.url}>
              <a href={s.url} target="_blank" rel="noopener noreferrer">
                {citeOf(s)}
              </a>
            </li>
          ))}
        </ul>
        <h3>Photos</h3>
        <ul>
          {credits.photos.map(({ month, image }) => (
            <li key={month}>
              {`${MONTH_NAMES[month]}: `}
              <a href={image.page} target="_blank" rel="noopener noreferrer">
                {image.credit}
              </a>
              {`, ${image.license}, via Wikimedia Commons`}
            </li>
          ))}
        </ul>
        <button ref={close} type="button" className="close" onClick={onClose}>
          Close
        </button>
      </div>
    </div>
  )
}
