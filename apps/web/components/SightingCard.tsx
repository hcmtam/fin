'use client'
import { useEffect, useState } from 'react'
import { fetchInat, inatPage, licenseLabel, licenseUrl, photoSize, type InatObservation, type InatPhoto } from '@/lib/inat'
import { CameraIcon } from './icons'

/** A clicked sighting dot: where, when, and its iNaturalist observation when it is one. */
export type PickedSighting = { at: [number, number]; m: number; y: number; d?: string; inat?: number }

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

/** "2 April 2022"; just the month and year when the record has no day. */
export function sightingDate(p: Pick<PickedSighting, 'd' | 'm' | 'y'>): string {
  const day = p.d?.match(/^(\d{4})-(\d{2})-(\d{2})$/)
  return day ? `${Number(day[3])} ${MONTHS[Number(day[2]) - 1]} ${day[1]}` : `${MONTHS[p.m]} ${p.y}`
}

/** The photo credit, short: a camera icon and "© author", with the licence (linked to its page) on the next line. */
function Credit({ photo }: { photo: InatPhoto }) {
  const url = photo.license ? licenseUrl(photo.license) : null
  return (
    <div className="credit">
      <span className="by">
        <CameraIcon />© {photo.author}
      </span>
      {photo.license && (
        <span className="lic">
          {url ? (
            <a href={url} target="_blank" rel="noopener noreferrer license">
              {licenseLabel(photo.license)}
            </a>
          ) : (
            licenseLabel(photo.license)
          )}
        </span>
      )}
    </div>
  )
}

// observations already fetched this visit, by iNaturalist number
const seen = new Map<number, InatObservation>()

type Result = { id: number; obs: InatObservation | null; failed: boolean }

type CardProps = {
  picked: PickedSighting | null
  /** the shown subscription's name, e.g. GBIF */
  subscription: string
  onClose: () => void
  fetcher?: typeof fetch
}

const keyOf = (p: PickedSighting) => `${p.at.join(',')}|${p.d ?? ''}|${p.inat ?? ''}`

/**
 * The detail card for a clicked sighting, over the ruler at the bottom right. It slides in from the
 * right edge when a dot is picked and back out when let go; picking another dot swaps what it shows
 * without sliding again.
 */
export function SightingCard({ picked, subscription, onClose, fetcher }: CardProps) {
  // the sighting on show, kept while the card slides out
  const [last, setLast] = useState(picked)
  if (picked && picked !== last) setLast(picked)
  const leaving = !picked && last !== null

  useEffect(() => {
    if (!picked) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [picked, onClose])

  if (!last) return null
  return (
    <aside
      className={`sighting${leaving ? ' leaving' : ''}`}
      role="dialog"
      aria-label="Sighting details"
      aria-hidden={leaving || undefined}
      inert={leaving}
      onAnimationEnd={(e) => {
        if (leaving && e.target === e.currentTarget) setLast(null)
      }}
    >
      <SightingDetails key={keyOf(last)} picked={last} subscription={subscription} onClose={onClose} fetcher={fetcher} />
    </aside>
  )
}

/**
 * What the card shows: the iNaturalist photo (fetched on click) with its credit, the date, place,
 * location and subscription. With no photo there is no photo area. Keyed per sighting, so a new
 * one starts on its first photo.
 */
function SightingDetails({ picked, subscription, onClose, fetcher }: CardProps & { picked: PickedSighting }) {
  const inat = picked.inat
  const [result, setResult] = useState<Result | null>(null)
  const [photo, setPhoto] = useState(0)
  const [shown, setShown] = useState<string | null>(null) // the photo URL that has finished loading
  const [retry, setRetry] = useState(0)

  // fetch the observation unless this visit already has it; state changes only when it answers
  useEffect(() => {
    if (inat === undefined || seen.has(inat)) return
    const ctrl = new AbortController()
    fetchInat(inat, { signal: ctrl.signal, fetcher })
      .then((obs) => {
        seen.set(inat, obs)
        setResult({ id: inat, obs, failed: false })
      })
      .catch((e: unknown) => {
        if ((e as { name?: string }).name !== 'AbortError') setResult({ id: inat, obs: null, failed: true })
      })
    return () => ctrl.abort()
  }, [inat, retry, fetcher])

  const obs = inat === undefined ? null : (seen.get(inat) ?? null)
  const failed = inat !== undefined && !obs && result?.id === inat && result.failed
  const loading = inat !== undefined && !obs && !failed
  const photos = obs?.photos ?? []
  const p = photos[Math.min(photo, photos.length - 1)]
  const src = p ? photoSize(p.url, 'medium') : null
  const [lon, lat] = picked.at

  return (
    <div className={`details${loading || p ? '' : ' nophoto'}`}>
      <button type="button" className="close" aria-label="Close" onClick={onClose}>
        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
          <path d="M6 6l12 12M18 6L6 18" />
        </svg>
      </button>
      {(loading || src) && (
        <div className={`photo${loading || shown !== src ? ' skel' : ''}`}>
          {src && (
            // eslint-disable-next-line @next/next/no-img-element -- a static export can't optimise iNaturalist's images
            <img
              key={src}
              src={src}
              alt={`Orca photo${photos.length > 1 ? ` ${photo + 1} of ${photos.length}` : ''}`}
              className={shown === src ? 'in' : ''}
              onLoad={() => setShown(src)}
            />
          )}
        </div>
      )}
      {photos.length > 1 && (
        <div className="thumbs">
          {photos.slice(0, 6).map((ph, k) => (
            <button key={ph.url} type="button" aria-label={`Photo ${k + 1}`} aria-pressed={k === photo} onClick={() => setPhoto(k)}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={ph.url} alt="" />
            </button>
          ))}
        </div>
      )}
      <div className="body">
        <div className="date">{sightingDate(picked)}</div>
        {obs?.place && <div className="place">{obs.place}</div>}
        <dl>
          <dt>Location</dt>
          <dd>
            {lat.toFixed(3)}, {lon.toFixed(3)}
          </dd>
          <dt>Subscription</dt>
          <dd>{subscription}</dd>
        </dl>
        {failed && (
          <div className="err" role="status">
            iNaturalist didn’t answer.{' '}
            <button
              type="button"
              onClick={() => {
                setResult(null)
                setRetry((n) => n + 1)
              }}
            >
              Try again
            </button>
          </div>
        )}
        {/* the source button, with the photo credit beside it */}
        {inat !== undefined && (
          <div className="foot">
            <a className="link" href={inatPage(inat)} target="_blank" rel="noopener noreferrer">
              View on iNaturalist ↗
            </a>
            {p && <Credit photo={p} />}
          </div>
        )}
      </div>
    </div>
  )
}
