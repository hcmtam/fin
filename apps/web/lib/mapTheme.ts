/** Base map themes for the picker, in the order shown. Stadia themes need a Stadia key off localhost. */
const OSM = '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
const STADIA = `© <a href="https://stadiamaps.com/">Stadia Maps</a> © <a href="https://openmaptiles.org/">OpenMapTiles</a> ${OSM}`

export type MapTheme = { id: string; name: string; tiles: string[]; tileSize: number; attribution: string }

export const THEMES: MapTheme[] = [
  {
    id: 'alidade_smooth_dark',
    name: 'Alidade Smooth Dark',
    tiles: ['https://tiles.stadiamaps.com/tiles/alidade_smooth_dark/{z}/{x}/{y}@2x.png'],
    tileSize: 512,
    attribution: STADIA,
  },
  { id: 'osm', name: 'OSM Standard', tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'], tileSize: 256, attribution: OSM },
  {
    id: 'opentopomap',
    name: 'OpenTopoMap',
    tiles: ['a', 'b', 'c'].map((s) => `https://${s}.tile.opentopomap.org/{z}/{x}/{y}.png`),
    tileSize: 256,
    attribution: `${OSM}, SRTM | © <a href="https://opentopomap.org">OpenTopoMap</a> (CC-BY-SA)`,
  },
  {
    id: 'alidade_smooth',
    name: 'Alidade Smooth',
    tiles: ['https://tiles.stadiamaps.com/tiles/alidade_smooth/{z}/{x}/{y}@2x.png'],
    tileSize: 512,
    attribution: STADIA,
  },
  {
    id: 'stamen_watercolor',
    name: 'Stamen Watercolor',
    tiles: ['https://tiles.stadiamaps.com/tiles/stamen_watercolor/{z}/{x}/{y}.jpg'],
    tileSize: 256,
    attribution: `© <a href="https://stadiamaps.com/">Stadia Maps</a> © <a href="https://stamen.com/">Stamen Design</a> ${OSM}`,
  },
]

export const DEFAULT_THEME = THEMES[0]!
export const MAP_THEME_KEY = 'fin.mapTheme'

export const themeById = (id: string | null | undefined): MapTheme => THEMES.find((t) => t.id === id) ?? DEFAULT_THEME

/** The raster source for a theme (attribution is our own fixed HTML). */
export const themeSource = (t: MapTheme) => ({ type: 'raster' as const, tiles: t.tiles, tileSize: t.tileSize, attribution: t.attribution })

/** One zoom-7 tile over the Salish Sea, for the picker's thumbnails. */
export function themeThumb(t: MapTheme, lon = -123.35, lat = 48.62, z = 7): string {
  const n = 2 ** z
  const x = Math.floor(((lon + 180) / 360) * n)
  const la = (lat * Math.PI) / 180
  const y = Math.floor(((1 - Math.log(Math.tan(la) + 1 / Math.cos(la)) / Math.PI) / 2) * n)
  return t.tiles[0]!.replace('{z}', String(z)).replace('{x}', String(x)).replace('{y}', String(y))
}

// --- saved choice, read through useSyncExternalStore ---
const listeners = new Set<() => void>()

export function mapThemeSnapshot(): MapTheme {
  let id: string | null = null
  try {
    id = localStorage.getItem(MAP_THEME_KEY)
  } catch {}
  return themeById(id)
}
export const mapThemeServerSnapshot = () => DEFAULT_THEME

export function subscribeMapTheme(fn: () => void): () => void {
  listeners.add(fn)
  window.addEventListener('storage', fn)
  return () => {
    listeners.delete(fn)
    window.removeEventListener('storage', fn)
  }
}

export function setMapTheme(id: string) {
  try {
    localStorage.setItem(MAP_THEME_KEY, themeById(id).id)
  } catch {}
  listeners.forEach((fn) => fn())
}
