import { describe, expect, it, vi } from 'vitest'
import { creditName, fetchInat, INAT_API, inatId, inatPage, licenseLabel, licenseUrl, photoSize } from './inat'

describe('inatId', () => {
  it('reads the observation number from an iNaturalist URL', () => {
    expect(inatId('https://www.inaturalist.org/observations/414169433')).toBe(414169433)
    expect(inatId('http://inaturalist.ca/observations/12')).toBe(12)
  })
  it('is null for other record ids', () => {
    expect(inatId('472662')).toBeNull()
    expect(inatId('https://observation.org/observation/1/')).toBeNull()
    expect(inatId(null)).toBeNull()
  })
})

it('links to the observation page', () => {
  expect(inatPage(5)).toBe('https://www.inaturalist.org/observations/5')
})

it('swaps the photo size in a URL', () => {
  expect(photoSize('https://x.s3.amazonaws.com/photos/1/square.jpg', 'medium')).toBe('https://x.s3.amazonaws.com/photos/1/medium.jpg')
  expect(photoSize('https://x/photos/1/square.jpeg?123', 'large')).toBe('https://x/photos/1/large.jpeg?123')
})

describe('photo credit', () => {
  it("reads the author from iNaturalist's credit line", () => {
    expect(creditName('(c) Tobin Sparling (he/him), some rights reserved (CC BY-NC)')).toBe('Tobin Sparling (he/him)')
    expect(creditName('(c) randifromky, all rights reserved')).toBe('randifromky')
    expect(creditName('Someone else')).toBe('Someone else')
  })
  it('labels and links the licence', () => {
    expect(licenseLabel('cc-by-nc')).toBe('CC BY-NC')
    expect(licenseLabel('cc0')).toBe('CC0')
    expect(licenseUrl('cc-by-nc')).toBe('https://creativecommons.org/licenses/by-nc/4.0/')
    expect(licenseUrl('cc-by-nc-sa')).toBe('https://creativecommons.org/licenses/by-nc-sa/4.0/')
    expect(licenseUrl('cc0')).toBe('https://creativecommons.org/publicdomain/zero/1.0/')
    expect(licenseUrl('gfdl')).toBeNull()
  })
})

describe('fetchInat', () => {
  const answer = (body: unknown, ok = true) => vi.fn(async () => ({ ok, status: ok ? 200 : 500, json: async () => body }) as Response)

  it('asks for one observation and returns its photos and place', async () => {
    const fetcher = answer({
      results: [
        {
          place_guess: 'Haro Strait',
          photos: [{ url: 'https://p/1/square.jpg', attribution: '(c) someone, some rights reserved (CC BY-NC)', license_code: 'cc-by-nc' }, { attribution: 'no url' }],
        },
      ],
    })
    const obs = await fetchInat(42, { fetcher })
    expect(fetcher).toHaveBeenCalledWith(INAT_API + '42', expect.anything())
    expect(obs).toEqual({
      photos: [{ url: 'https://p/1/square.jpg', attribution: '(c) someone, some rights reserved (CC BY-NC)', author: 'someone', license: 'cc-by-nc' }],
      place: 'Haro Strait',
    })
  })

  it('returns no photos for an observation without any', async () => {
    expect(await fetchInat(1, { fetcher: answer({ results: [] }) })).toEqual({ photos: [], place: null })
  })

  it('throws when iNaturalist answers with an error', async () => {
    await expect(fetchInat(1, { fetcher: answer({}, false) })).rejects.toThrow('iNaturalist answered 500')
  })
})
