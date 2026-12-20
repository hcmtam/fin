import { describe, expect, it } from 'vitest'
import { seasonOf } from './year'
import { eventYearMonth, obisNote, toSightings, viewWkt, widenYears, yearsOf } from './obis'

const view: [number, number, number, number] = [-123.29, 48.44, -122.991, 49.03]

describe('OBIS connector', () => {
  it('writes the view as a WKT polygon, closed and clamped', () => {
    expect(viewWkt(view)).toBe('POLYGON((-123.29 48.44,-122.991 48.44,-122.991 49.03,-123.29 49.03,-123.29 48.44))')
    expect(viewWkt([-200, -95, 200, 95])).toBe('POLYGON((-180 -90,180 -90,180 90,-180 90,-180 -90))')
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

  it('says how fresh the OBIS records are', () => {
    expect(obisNote('2026-12-15T06:00:00Z')).toBe('OBIS data as of 15 Dec 2026')
    expect(obisNote(null)).toBe('OBIS data fetched live')
    expect(obisNote(undefined)).toBeNull()
  })
})

describe('OBIS year range', () => {
  it('widens a range to take in another, and keeps either when the other is null', () => {
    expect(widenYears([2019, 2024], [2022, 2026])).toEqual([2019, 2026])
    expect(widenYears([2019, 2024], [2020, 2021])).toEqual([2019, 2024])
    expect(widenYears(null, [2020, 2021])).toEqual([2020, 2021])
    expect(widenYears([2020, 2021], null)).toEqual([2020, 2021])
    expect(widenYears(null, null)).toBeNull()
  })

  it('reads the first and last year of some records, skipping undated ones', () => {
    const r = (eventDate: string | null) => ({ id: 'x', decimalLongitude: 0, decimalLatitude: 0, eventDate })
    expect(yearsOf([r('2021-03-01'), r(null), r('1758'), r('2026-12')])).toEqual([2021, 2026])
    expect(yearsOf([r(null)])).toBeNull()
  })
})
