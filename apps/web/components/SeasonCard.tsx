import type { StoryCard } from '@/lib/story'
import { SEASONS, seasonOf } from '@/lib/year'
import { citeOf } from './StoryCardBody'

const link = (href: string, text: string) => (
  <a href={href} target="_blank" rel="noopener noreferrer">
    {text}
  </a>
)

/** A season's story: the month card's photo, title and orcas text, with its main source and photo credit. */
export function SeasonCard({ card, on, onFocus }: { card: StoryCard; on: boolean; onFocus?: () => void }) {
  const season = SEASONS[seasonOf(card.period.month)]!
  const source = card.credits.find((c) => c.role === 'primary')!
  return (
    <article className="card s-card" data-on={on} style={{ ['--c' as string]: season.color }} onFocus={onFocus}>
      <div className="kick">
        <i />
        {season.name}
      </div>
      <h2>{card.title}</h2>
      <p className="sub">{card.subtitle}</p>
      {card.image && (
        <figure className="photo">
          {/* eslint-disable-next-line @next/next/no-img-element -- remote free-licence photo, credited below */}
          <img src={card.image.src} alt={card.image.alt} loading="lazy" draggable={false} />
        </figure>
      )}
      <div className="body">
        {card.tabs[0]!.body.split(/\n\s*\n/).map((p, i) => (
          <p key={i}>{p.trim()}</p>
        ))}
      </div>
      <div className="credit">
        <div>
          <span className="lbl">{card.sourceLabel}: </span>
          {link(source.url, citeOf(source))}
        </div>
        {card.image && (
          <div className="photo-credit">
            Photo: {link(card.image.page, card.image.credit)}, {card.image.license}
          </div>
        )}
      </div>
    </article>
  )
}
