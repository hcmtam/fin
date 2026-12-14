/**
 * iNaturalist photos for a sighting: most GBIF rows are iNaturalist observations (their
 * occurrenceID is the observation's page). The browser asks iNaturalist's API for one
 * observation when its dot is clicked. https://api.inaturalist.org/v1/docs/
 */
export const INAT_API = 'https://api.inaturalist.org/v1/observations/'

const PAGE = /inaturalist\.(?:org|ca)\/observations\/(\d+)/

/** The observation number in an iNaturalist observation URL, or null for any other record id. */
export function inatId(ref: string | null | undefined): number | null {
  const hit = ref ? PAGE.exec(ref) : null
  return hit ? Number(hit[1]) : null
}

export const inatPage = (id: number) => `https://www.inaturalist.org/observations/${id}`

/** iNaturalist photo URLs end in a size name ("square" by default); swap it for another size. */
export const photoSize = (url: string, size: 'square' | 'small' | 'medium' | 'large') => url.replace(/\/square\.(\w+)(\?|$)/, `/${size}.$1$2`)

/** author: who to credit; license: iNaturalist's code, e.g. "cc-by-nc" (null: all rights reserved) */
export type InatPhoto = { url: string; attribution: string; author: string; license: string | null }
export type InatObservation = { photos: InatPhoto[]; place: string | null }

/** The name in iNaturalist's credit line "(c) name, some rights reserved (CC BY-NC)"; the whole line if it reads otherwise. */
export function creditName(attribution: string): string {
  return attribution.match(/^\(c\)\s*(.+?),\s*(?:some|all|no) rights reserved/i)?.[1]?.trim() || attribution
}

/** "cc-by-nc" -> "CC BY-NC", "cc0" -> "CC0" */
export const licenseLabel = (code: string) => code.toUpperCase().replace(/^CC-/, 'CC ')

/** The Creative Commons page for a licence code, or null when it isn't one. */
export function licenseUrl(code: string): string | null {
  if (code === 'cc0') return 'https://creativecommons.org/publicdomain/zero/1.0/'
  const kind = code.match(/^cc-((?:by)(?:-nc)?(?:-sa|-nd)?)$/)?.[1]
  return kind ? `https://creativecommons.org/licenses/${kind}/4.0/` : null
}

/** One observation's photos and place. Throws on a network or API error; pass a signal to cancel. */
export async function fetchInat(id: number, opts: { signal?: AbortSignal; fetcher?: typeof fetch } = {}): Promise<InatObservation> {
  const res = await (opts.fetcher ?? fetch)(INAT_API + id, { signal: opts.signal })
  if (!res.ok) throw new Error(`iNaturalist answered ${res.status}`)
  const body = (await res.json()) as {
    results?: { place_guess?: string | null; photos?: { url?: string; attribution?: string; license_code?: string | null }[] }[]
  }
  const obs = body.results?.[0]
  return {
    photos: (obs?.photos ?? [])
      .filter((p) => p.url)
      .map((p) => {
        const attribution = p.attribution ?? ''
        return { url: p.url!, attribution, author: creditName(attribution), license: p.license_code || null }
      }),
    place: obs?.place_guess || null,
  }
}
