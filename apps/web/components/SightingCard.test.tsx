import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { SightingCard, sightingDate, type PickedSighting } from './SightingCard'

const answer = (body: unknown, ok = true) => vi.fn(async () => ({ ok, status: ok ? 200 : 500, json: async () => body }) as Response)
const obs = (id: number, photos: { url: string; attribution: string; license_code?: string }[], place = 'Haro Strait') => ({ id, results: [{ place_guess: place, photos }] })
const at: [number, number] = [-123.3672, 48.7801]

describe('sightingDate', () => {
  it('reads a day, or falls back to the month and year', () => {
    expect(sightingDate({ d: '2022-04-02', m: 3, y: 2022 })).toBe('2 April 2022')
    expect(sightingDate({ m: 11, y: 2020 })).toBe('December 2020')
  })
})

describe('SightingCard', () => {
  it('shows nothing when no sighting is picked', () => {
    const { container } = render(<SightingCard picked={null} subscription="GBIF" onClose={() => {}} />)
    expect(container).toBeEmptyDOMElement()
  })

  it('shows the date, location and subscription, with no photo area for a record without one', () => {
    const fetcher = answer({})
    const picked: PickedSighting = { at, m: 4, y: 2024, d: '2024-05-24' }
    const { container } = render(<SightingCard picked={picked} subscription="GBIF" onClose={() => {}} fetcher={fetcher} />)
    expect(screen.getByRole('dialog', { name: 'Sighting details' })).toBeInTheDocument()
    expect(screen.getByText('24 May 2024')).toBeInTheDocument()
    expect(screen.getByText('Location').nextSibling).toHaveTextContent('48.780, -123.367')
    expect(screen.getByText('Subscription').nextSibling).toHaveTextContent('GBIF')
    expect(container.querySelector('.photo')).toBeNull()
    expect(screen.queryByRole('link')).toBeNull()
    expect(fetcher).not.toHaveBeenCalled()
    for (const gone of ['License', 'Observer', 'Quality', 'Record', 'Position']) expect(screen.queryByText(gone)).toBeNull()
  })

  it("fetches an iNaturalist sighting's photo on click and credits it", async () => {
    const fetcher = answer(obs(101, [{ url: 'https://p/1/square.jpg', attribution: '(c) someone, some rights reserved (CC BY-NC)', license_code: 'cc-by-nc' }]))
    render(<SightingCard picked={{ at, m: 3, y: 2022, d: '2022-04-02', inat: 101 }} subscription="GBIF" onClose={() => {}} fetcher={fetcher} />)
    expect(fetcher).toHaveBeenCalledWith('https://api.inaturalist.org/v1/observations/101', expect.anything())
    const img = await screen.findByRole('img', { name: 'Orca photo' })
    expect(img).toHaveAttribute('src', 'https://p/1/medium.jpg')
    // the short credit: a camera icon (read as "Photo"), the author and the licence, linked
    const credit = document.querySelector('.credit')!
    expect(credit.querySelector('.by')).toHaveTextContent(/^© someone$/)
    expect(credit.querySelector('.lic')).toHaveTextContent(/^CC BY-NC$/) // on its own line
    expect(screen.getByRole('img', { name: 'Photo' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'CC BY-NC' })).toHaveAttribute('href', 'https://creativecommons.org/licenses/by-nc/4.0/')
    expect(screen.getByText('Haro Strait')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /View on iNaturalist/ })).toHaveAttribute('href', 'https://www.inaturalist.org/observations/101')
    // the credit sits right beside the source button
    expect(screen.getByRole('link', { name: /View on iNaturalist/ }).nextElementSibling).toBe(credit)
  })

  it('switches photos from the thumbnails', async () => {
    const fetcher = answer(obs(102, [{ url: 'https://p/1/square.jpg', attribution: 'a' }, { url: 'https://p/2/square.jpg', attribution: 'b' }]))
    render(<SightingCard picked={{ at, m: 3, y: 2022, inat: 102 }} subscription="GBIF" onClose={() => {}} fetcher={fetcher} />)
    fireEvent.click(await screen.findByRole('button', { name: 'Photo 2' }))
    expect(screen.getByRole('img', { name: 'Orca photo 2 of 2' })).toHaveAttribute('src', 'https://p/2/medium.jpg')
    expect(document.querySelector('.credit')).toHaveTextContent('© b')
  })

  it('drops the photo area when the observation has no photo', async () => {
    const fetcher = answer(obs(103, []))
    const { container } = render(<SightingCard picked={{ at, m: 3, y: 2022, inat: 103 }} subscription="GBIF" onClose={() => {}} fetcher={fetcher} />)
    await waitFor(() => expect(container.querySelector('.photo')).toBeNull())
    expect(screen.getByRole('link', { name: /View on iNaturalist/ })).toBeInTheDocument()
  })

  it('offers to try again when iNaturalist does not answer', async () => {
    const fetcher = vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValue({ ok: true, status: 200, json: async () => obs(104, [{ url: 'https://p/4/square.jpg', attribution: 'c' }]) })
    const { container } = render(<SightingCard picked={{ at, m: 3, y: 2022, inat: 104 }} subscription="GBIF" onClose={() => {}} fetcher={fetcher} />)
    fireEvent.click(await screen.findByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('img', { name: 'Orca photo' })).toBeInTheDocument()
    expect(container.querySelector('.err')).toBeNull()
  })

  it('slides out before it goes, and swaps sightings without sliding again', () => {
    const a: PickedSighting = { at, m: 3, y: 2022, d: '2022-04-02' }
    const b: PickedSighting = { at: [-123, 48.5], m: 4, y: 2023, d: '2023-05-01' }
    const { rerender, container } = render(<SightingCard picked={a} subscription="GBIF" onClose={() => {}} />)
    const card = container.querySelector('.sighting')!
    rerender(<SightingCard picked={b} subscription="GBIF" onClose={() => {}} />)
    expect(container.querySelector('.sighting')).toBe(card) // same card, new content
    expect(screen.getByText('1 May 2023')).toBeInTheDocument()
    rerender(<SightingCard picked={null} subscription="GBIF" onClose={() => {}} />)
    expect(card).toHaveClass('leaving') // still there while it slides out
    expect(screen.getByText('1 May 2023')).toBeInTheDocument()
    fireEvent.animationEnd(card)
    expect(container.querySelector('.sighting')).toBeNull()
  })

  it('closes from its button and from Escape', () => {
    const onClose = vi.fn()
    render(<SightingCard picked={{ at, m: 3, y: 2022 }} subscription="OBIS" onClose={onClose} />)
    fireEvent.click(screen.getByRole('button', { name: 'Close' }))
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(onClose).toHaveBeenCalledTimes(2)
  })
})
