import type { FeatureCollection, Polygon } from 'geojson'

/**
 * The heat map drawn as a density grid on the map's own tile grid (Web Mercator): each level
 * splits every cell into 4. The grid is fixed at one level, so the cells stay the same size on
 * the water at every zoom: about 1.6 km here, 6 levels finer than the month view (zoom 8).
 */

/** The grid's level on the map's tile grid. */
export const GRID_LEVEL = 14
/** Most empty cells drawn; zoomed far out, the view would hold too many, so only filled ones show. */
export const MAX_EMPTY_CELLS = 40000


/** How many cells a view spans at level g. */
export function cellCount(view: View, g: number): number {
  const [x0, y0, x1, y1] = cellRange(view, g)
  return (x1 - x0 + 1) * (y1 - y0 + 1)
}

const tileX = (lon: number, g: number) => ((lon + 180) / 360) * 2 ** g
const tileY = (lat: number, g: number) => {
  const r = (lat * Math.PI) / 180
  return ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * 2 ** g
}
export const lonOf = (x: number, g: number) => (x / 2 ** g) * 360 - 180
export const latOf = (y: number, g: number) => (180 / Math.PI) * Math.atan(Math.sinh(Math.PI - (2 * Math.PI * y) / 2 ** g))

/** [west, south, east, north] in degrees */
export type View = [number, number, number, number]

/** The cells covering a view at level g, as [x0, y0, x1, y1] tile indexes (y grows southwards). */
export function cellRange([w, s, e, n]: View, g: number): [number, number, number, number] {
  return [Math.floor(tileX(w, g)), Math.floor(tileY(n, g)), Math.floor(tileX(e, g)), Math.floor(tileY(s, g))]
}

/**
 * Count points into the level-g cells; max is the busiest cell's count. With a view, every cell
 * across it is drawn, empty ones with n = 0, and points outside it are left out.
 */
export function densityGrid(points: [number, number][], g: number, view?: View): { cells: FeatureCollection<Polygon, { n: number }>; max: number } {
  const counts = new Map<string, number>()
  const range = view ? cellRange(view, g) : null
  if (range) {
    const [x0, y0, x1, y1] = range
    for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) counts.set(`${x}:${y}`, 0)
  }
  for (const [lon, lat] of points) {
    const x = Math.floor(tileX(lon, g))
    const y = Math.floor(tileY(lat, g))
    if (range && (x < range[0] || x > range[2] || y < range[1] || y > range[3])) continue
    const k = `${x}:${y}`
    counts.set(k, (counts.get(k) ?? 0) + 1)
  }
  let max = 0
  const features = [...counts].map(([k, n]) => {
    const [x, y] = k.split(':').map(Number) as [number, number]
    const w = lonOf(x, g)
    const e = lonOf(x + 1, g)
    const no = latOf(y, g)
    const s = latOf(y + 1, g)
    max = Math.max(max, n)
    return {
      type: 'Feature' as const,
      properties: { n },
      geometry: { type: 'Polygon' as const, coordinates: [[[w, s], [e, s], [e, no], [w, no], [w, s]]] },
    }
  })
  return { cells: { type: 'FeatureCollection', features }, max }
}
