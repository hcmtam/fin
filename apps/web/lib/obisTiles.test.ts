import { describe, expect, it, vi } from 'vitest'
import { viewWkt } from './obis'
import { ancestors, evict, fetchStaticTile, fetchTile, loadIndex, PAGE, pageUrl, recordsInView, tilesFor, tileView } from './obisTiles'

describe('OBIS tiles', () => {
  it('covers a regional view with a few level 5 tiles', () => {
    const t = tilesFor([-125, 47, -122, 50])
    expect(t.every((x) => x.g === 5)).toBe(true)
    expect(t.length).toBeLessThanOrEqual(4)
  })

  it('steps to a coarser level for a world view', () => {
    const t = tilesFor([-180, -85, 180, 85])
    expect(t.length).toBeLessThanOrEqual(24)
    expect(t[0]!.g).toBeLessThan(5)
  })

  it('lists parents nearest first', () => {
    expect(ancestors({ g: 2, x: 3, y: 1 })).toEqual([{ g: 1, x: 1, y: 0 }, { g: 0, x: 0, y: 0 }])
  })

  it('pages with after until a short page', async () => {
    const full = Array.from({ length: PAGE }, (_, i) => ({ id: `a${i}`, decimalLongitude: 0, decimalLatitude: 0 }))
    const fetcher = vi.fn()
      .mockResolvedValueOnce({ ok: true, json: async () => ({ results: full }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ results: [{ id: 'b', decimalLongitude: 0, decimalLatitude: 0 }] }) })
    const r = await fetchTile({ g: 5, x: 1, y: 1 }, { fetcher: fetcher as unknown as typeof fetch })
    expect(r.requests).toBe(2)
    expect(r.records).toHaveLength(PAGE + 1)
    expect(fetcher.mock.calls[1]![0]).toContain(`after=a${PAGE - 1}`)
  })

  it('asks OBIS for the orcas in a tile, only the fields the map needs', () => {
    const t = { g: 5, x: 4, y: 11 }
    const u = new URL(pageUrl(t))
    expect(u.origin + u.pathname).toBe('https://api.obis.org/v3/occurrence')
    expect(u.searchParams.get('scientificname')).toBe('Orcinus orca')
    expect(u.searchParams.get('geometry')).toBe(viewWkt(tileView(t)))
    expect(u.searchParams.get('fields')).toBe('id,decimalLongitude,decimalLatitude,eventDate')
    expect(u.searchParams.get('size')).toBe(String(PAGE))
    expect(u.searchParams.has('after')).toBe(false)
  })

  it('the tiles for a view cover all of it', () => {
    const view: [number, number, number, number] = [-124, 47.5, -123, 48.5]
    const areas = tilesFor(view).map(tileView)
    const inside = ([lon, lat]: [number, number]) => areas.some(([w, s, e, n]) => lon >= w && lon <= e && lat >= s && lat <= n)
    for (const p of [[-124, 47.5], [-123, 48.5], [-123.5, 48]] as [number, number][]) expect(inside(p)).toBe(true)
  })

  it('throws when OBIS answers with an error', async () => {
    const fetcher = async () => new Response('down', { status: 503 })
    await expect(fetchTile({ g: 5, x: 4, y: 11 }, { fetcher: fetcher as unknown as typeof fetch })).rejects.toThrow('OBIS answered 503')
  })

  it('keeps each record once and only inside the view', () => {
    const a = { id: '1', decimalLongitude: 1, decimalLatitude: 1 }
    const b = { id: '2', decimalLongitude: 9, decimalLatitude: 9 }
    expect(recordsInView([[a, b], [a]], [0, 0, 5, 5])).toEqual([a])
  })

  describe('pre-built tile files', () => {
    const index = { taken: '2026-12-15T06:00:00Z', total: 1, tiles: ['5/5/11'] }

    it('a tile not in the index is empty and costs no request', async () => {
      const fetcher = vi.fn()
      const r = await fetchStaticTile({ g: 5, x: 9, y: 9 }, '/fin', index, fetcher as unknown as typeof fetch)
      expect(fetcher).not.toHaveBeenCalled()
      expect(r).toEqual({ records: [], requests: 0 })
    })

    it('reads a tile file under the base path, as OBIS records', async () => {
      const fetcher = vi.fn<(url: string) => Promise<Response>>(async () => new Response(JSON.stringify([[-123.2, 48.5, '2019-07-10']])))
      const r = await fetchStaticTile({ g: 5, x: 5, y: 11 }, '/fin', index, fetcher as unknown as typeof fetch)
      expect(fetcher.mock.calls[0]![0]).toBe('/fin/obis-tiles/5/5/11.json')
      expect(r.requests).toBe(1)
      expect(r.records).toHaveLength(1)
      expect(r.records[0]).toMatchObject({ decimalLongitude: -123.2, decimalLatitude: 48.5, eventDate: '2019-07-10' })
    })

    it('has no index when the files were not built', async () => {
      const fetcher = async () => new Response('', { status: 404 })
      expect(await loadIndex('', fetcher as unknown as typeof fetch)).toBeNull()
    })

    it('a server or network failure is not "not built": it throws, so it can be retried', async () => {
      const down = async () => new Response('', { status: 503 })
      await expect(loadIndex('', down as unknown as typeof fetch)).rejects.toThrow()
      const offline = async () => {
        throw new TypeError('network')
      }
      await expect(loadIndex('', offline as unknown as typeof fetch)).rejects.toThrow()
    })

    it('reads the index when it is there', async () => {
      const fetcher = vi.fn<(url: string) => Promise<Response>>(async () => new Response(JSON.stringify(index)))
      expect(await loadIndex('/fin', fetcher as unknown as typeof fetch)).toEqual(index)
      expect(fetcher.mock.calls[0]![0]).toBe('/fin/obis-tiles/index.json')
    })
  })

  it('trims the oldest tiles past the limit, but never one the view still needs', () => {
    const rec = { id: 'r', decimalLongitude: 0, decimalLatitude: 0 }
    const c = new Map([
      ['2/0/1', [rec, rec, rec]],
      ['5/1/1', [rec, rec]],
      ['5/2/2', [rec, rec]],
    ])
    evict(c, 5, new Set(['2/0/1']))
    expect([...c.keys()]).toEqual(['2/0/1', '5/2/2'])
  })
})
