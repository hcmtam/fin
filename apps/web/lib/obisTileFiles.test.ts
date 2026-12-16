import { describe, expect, it } from 'vitest'
import { bucket, checkComplete, tileOf } from './obisTileFiles'

const salish = { id: 'a', decimalLongitude: -123.5, decimalLatitude: 48.5, eventDate: '2019-07-10T19:20:25-07:00' }

describe('OBIS tile files', () => {
  it('puts a point in its tile', () => {
    expect(tileOf(-123.5, 48.5, 5)).toEqual({ g: 5, x: 5, y: 11 })
  })

  it('clamps points on the edge of the world into a valid tile', () => {
    expect(tileOf(180, 89, 5)).toEqual({ g: 5, x: 31, y: 0 })
    expect(tileOf(-180, -89, 5)).toEqual({ g: 5, x: 0, y: 31 })
  })

  it('files a record under its tile at every level, with a day-long date', () => {
    const b = bucket([salish])
    expect([...b.keys()].sort()).toEqual(['0/0/0', '1/0/0', '2/0/1', '3/1/2', '4/2/5', '5/5/11'].sort())
    for (const rows of b.values()) expect(rows).toEqual([[-123.5, 48.5, '2019-07-10']])
  })

  it('leaves out records without a date or a position', () => {
    const b = bucket([
      { ...salish, eventDate: null },
      { ...salish, decimalLongitude: Number.NaN },
    ])
    expect(b.size).toBe(0)
  })

  it('refuses a download well short of what OBIS reports', () => {
    expect(() => checkComplete(34000, 38822)).toThrow()
    expect(() => checkComplete(38000, 38822)).not.toThrow()
  })

  it('refuses an empty or unreported OBIS answer', () => {
    expect(() => checkComplete(0, 0)).toThrow()
    expect(() => checkComplete(500, 500)).toThrow()
    expect(() => checkComplete(38000, Number.NaN)).toThrow()
  })
})
