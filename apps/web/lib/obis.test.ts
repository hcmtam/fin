import { describe, expect, it, vi } from 'vitest'
import { seasonOf } from './year'
import { OBIS_MAX, eventYearMonth, fetchObis, obisUrl, toSightings, viewWkt } from './obis'

const view: [number, number, number, number] = [-123.29, 48.44, -122.991, 49.03]

describe('OBIS connector', () => {
  it('writes the view as a WKT polygon, closed and clamped', () => {
    expect(viewWkt(view)).toBe('POLYGON((-123.29 48.44,-122.991 48.44,-122.991 49.03,-123.29 49.03,-123.29 48.44))')
    expect(viewWkt([-200, -95, 200, 95])).toBe('POLYGON((-180 -90,180 -90,180 90,-180 90,-180 -90))')
  })

  it('asks for orcas in the view, only the fields the map needs', () => {
    const u = new URL(obisUrl(view))
    expect(u.origin + u.pathname).toBe('https://api.obis.org/v3/occurrence')
    expect(u.searchParams.get('scientificname')).toBe('Orcinus orca')
    expect(u.searchParams.get('geometry')).toBe(viewWkt(view))
    expect(u.searchParams.get('fields')).toBe('id,decimalLongitude,decimalLatitude,eventDate')
    expect(u.searchParams.get('size')).toBe(String(OBIS_MAX))
  })

  it('reads the year and month from the date forms OBIS uses', () => {
    expect(eventYearMonth('2019-07-10T19:20:25-07:00')).toEqual({ y: 2019, m: 6 })
    expect(eventYearMonth('2025-09')).toEqual({ y: 2025, m: 8 })
    expect(eventYearMonth('2019-07-01/2019-07-03')).toEqual({ y: 2019, m: 6 })
    expect(eventYearMonth('2019')).toBeNull()
    expect(eventYearMonth(null)).toBeNull()
    expect(eventYearMonth('2019-13-01')).toBeNull()
  })

  it('turns records into sightings with month, year and season, skipping undated ones', () => {
    const { sightings, years } = toSightings([
      { id: 'a', decimalLongitude: -123.2, decimalLatitude: 48.47, eventDate: '2009-09-11T17:39:00-05:00' },
      { id: 'b', decimalLongitude: -123.17, decimalLatitude: 48.52, eventDate: '2025-01-27' },
      { id: 'c', decimalLongitude: -123.1, decimalLatitude: 48.5, eventDate: null },
    ])
    expect(sightings.features).toHaveLength(2)
    expect(sightings.features[0]!.properties).toEqual({ m: 8, y: 2009, s: seasonOf(8), pod: null, d: '2009-09-11' })
    expect(sightings.features[1]!.properties.d).toBe('2025-01-27')
    expect(sightings.features[1]!.geometry.coordinates).toEqual([-123.17, 48.52])
    expect(years).toEqual([2009, 2025])
  })

  it('gives a month-only record no day', () => {
    const { sightings } = toSightings([{ id: 'a', decimalLongitude: -123.2, decimalLatitude: 48.47, eventDate: '2009-09' }])
    expect(sightings.features[0]!.properties.d).toBeUndefined()
  })

  it('fetches a view and reports the total OBIS holds there', async () => {
    const fetcher = vi.fn(async () =>
      new Response(JSON.stringify({ total: 699, results: [{ id: 'a', decimalLongitude: -123.2, decimalLatitude: 48.47, eventDate: '2019-07-10' }] })),
    )
    const r = await fetchObis(view, { fetcher: fetcher as unknown as typeof fetch })
    expect(fetcher).toHaveBeenCalledWith(obisUrl(view), { signal: undefined })
    expect(r.total).toBe(699)
    expect(r.sightings.features).toHaveLength(1)
    expect(r.years).toEqual([2019, 2019])
  })

  it('throws when OBIS answers with an error', async () => {
    const fetcher = async () => new Response('down', { status: 503 })
    await expect(fetchObis(view, { fetcher: fetcher as unknown as typeof fetch })).rejects.toThrow('OBIS answered 503')
  })
})
