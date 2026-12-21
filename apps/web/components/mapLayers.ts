import type { ExpressionSpecification, GeoJSONSource, Map as MLMap, MapGeoJSONFeature, Marker } from 'maplibre-gl'
import { GRID_LEVEL, MAX_EMPTY_CELLS, cellCount, cellRange, densityGrid, type View } from '@/lib/densityGrid'
import type { SourceData } from '@/lib/geo'
import { dotsFilter, drawnCollection, fullCollection } from '@/lib/mapData'
import { themeSource, type MapTheme } from '@/lib/mapTheme'
import type { Style } from '@/lib/presentation'
import { heatStops, type StyleColors } from '@/lib/styleColors'
import { headAt, seasonMonths, seasonOf, seasonStart, type PathNode } from '@/lib/year'

/** MapLibre work for FinMap, outside React: the shared layers, each track's layers, the heat grid and the markers. */

export type MapTrack = { id: string; color: string }
/** Everything the map draws, as FinMap was last given it. */
export type DrawState = {
  tracks: MapTrack[]
  nodes: Record<string, PathNode[]>
  sightings: SourceData['sightings']
  hidden: string[]
  styles: Style[]
  colors: StyleColors
}

const vis = (on: boolean) => (on ? 'visible' : 'none')
/** glow colour per track; match needs a pair, so a single track gets its colour twice */
const trackColor = (tracks: MapTrack[]): ExpressionSpecification | string =>
  tracks.length === 0 ? '#ffffff' : (['match', ['get', 'pod'], ...tracks.flatMap((t) => [t.id, t.color]), tracks[0]!.color] as unknown as ExpressionSpecification)
const idIn = (ids: string[]): ExpressionSpecification => ['in', ['get', 'pod'], ['literal', ids]]
const trackLayers = (id: string) => [`full-${id}`, `drawn-${id}`, `drawn-${id}-inferred`]
const shownIds = (s: Pick<DrawState, 'tracks' | 'hidden'>) => s.tracks.map((x) => x.id).filter((id) => !s.hidden.includes(id))

export const viewOf = (map: MLMap): View => {
  const b = map.getBounds()
  return [b.getWest(), b.getSouth(), b.getEast(), b.getNorth()]
}

/** Replace the base raster in place, keeping it under everything else. */
export function swapBase(map: MLMap, theme: MapTheme) {
  const above = map.getStyle().layers[map.getStyle().layers.findIndex((l) => l.id === 'base') + 1]?.id
  if (map.getLayer('base')) map.removeLayer('base')
  if (map.getSource('base')) map.removeSource('base')
  map.addSource('base', themeSource(theme))
  map.addLayer({ id: 'base', type: 'raster', source: 'base' }, above)
}

/** The clicked sighting's marker: a glow that beats once and sends out a ring (CSS .pick-star). */
export function pickEl(): HTMLDivElement {
  const el = document.createElement('div')
  el.className = 'pick-star'
  el.setAttribute('aria-hidden', 'true')
  el.innerHTML = '<span class="glow"></span><span class="core"></span><span class="ring"></span>'
  return el
}

function orcaEl(color: string): HTMLDivElement {
  const el = document.createElement('div')
  el.className = 'orca'
  el.setAttribute('aria-hidden', 'true')
  el.style.setProperty('--c', color)
  el.innerHTML =
    '<svg viewBox="0 0 34 34"><path d="M5 21c3-7 11-10 18-8l4-5 1 7c2 1 3 3 2 5-6 3-17 4-25 1z" fill="#fff"/></svg>'
  return el
}

/**
 * The sources and the layers every source shares; each source's own line layers go in around them
 * (setTracks). The heat map's grid goes first, under everything, so path and dots read on top of it.
 */
export function addSharedLayers(map: MLMap, dotsOn: boolean) {
  const empty = { type: 'FeatureCollection' as const, features: [] }
  for (const id of ['full', 'drawn', 'dots', 'cells']) map.addSource(id, { type: 'geojson', data: empty })
  map.addLayer({ id: 'cells', type: 'fill', source: 'cells', paint: { 'fill-opacity': 1, 'fill-antialias': false } }) // no seams between cells
  // neon dots: a soft halo under each solid dot makes the bright season colours glow
  map.addLayer({
    id: 'halo',
    type: 'circle',
    source: 'dots',
    layout: { visibility: vis(dotsOn) },
    paint: { 'circle-radius': 10, 'circle-blur': 1, 'circle-opacity': 0.55 },
  })
  map.addLayer({
    id: 'dots',
    type: 'circle',
    source: 'dots',
    layout: { visibility: vis(dotsOn) },
    paint: { 'circle-radius': 4, 'circle-opacity': 1, 'circle-stroke-color': '#0a0807', 'circle-stroke-width': 0.6 },
  })
  map.addLayer({
    id: 'glow',
    type: 'line',
    source: 'drawn',
    layout: { 'line-cap': 'round', 'line-join': 'round' },
    paint: { 'line-width': 12, 'line-opacity': 0.25, 'line-blur': 6 },
  })
}

/**
 * Shows the chosen styles: the path (lines, glow and the orca markers), the heat map and the dots.
 * With others on, the heat map steps back.
 */
export function applyStyles(map: MLMap, { styles, tracks, hidden, colors }: DrawState, markers: Map<string, Marker>) {
  const path = styles.includes('path')
  for (const tr of tracks) {
    const on = path && !hidden.includes(tr.id)
    for (const id of trackLayers(tr.id)) if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', vis(on))
    const m = markers.get(tr.id)
    if (m) m.getElement().hidden = !on
  }
  map.setLayoutProperty('glow', 'visibility', vis(path))
  map.setLayoutProperty('dots', 'visibility', vis(styles.includes('dots')))
  map.setLayoutProperty('halo', 'visibility', vis(styles.includes('dots')))
  map.setLayoutProperty('cells', 'visibility', vis(styles.includes('heat')))
  map.setPaintProperty('cells', 'fill-opacity', styles.length === 1 ? 1 : 0.7)
  const d = colors.dots
  const dotColor = ['match', ['get', 's'], 0, d[0], 1, d[1], 2, d[2], d[3]] as unknown as ExpressionSpecification
  map.setPaintProperty('dots', 'circle-color', dotColor)
  map.setPaintProperty('halo', 'circle-color', dotColor)
}

/** Replaces the track line layers (one set per track) and returns their ids, for the next call to remove. */
export function setTracks(map: MLMap, s: DrawState, t: number, old: string[]): string[] {
  const ids = s.tracks.map((x) => x.id)
  const drawn = (id: string) => s.styles.includes('path') && !s.hidden.includes(id)
  for (const id of old) if (map.getLayer(id)) map.removeLayer(id)
  ;(map.getSource('full') as GeoJSONSource).setData(fullCollection(s.nodes, ids))
  ;(map.getSource('dots') as GeoJSONSource).setData(s.sightings)
  const added: string[] = []
  for (const tr of s.tracks) {
    map.addLayer(
      {
        id: `full-${tr.id}`,
        type: 'line',
        source: 'full',
        filter: ['==', ['get', 'pod'], tr.id],
        layout: { visibility: vis(drawn(tr.id)) },
        paint: { 'line-color': tr.color, 'line-opacity': 0.35, 'line-width': 1.5, 'line-dasharray': [2, 3] },
      },
      'halo', // under the dots and their glow
    )
    // a dasharray can't be data-driven, so inferred runs get their own layer
    map.addLayer({
      id: `drawn-${tr.id}`,
      type: 'line',
      source: 'drawn',
      filter: ['all', ['==', ['get', 'pod'], tr.id], ['==', ['get', 'inferred'], false]],
      layout: { 'line-cap': 'round', 'line-join': 'round', visibility: vis(drawn(tr.id)) },
      paint: { 'line-color': tr.color, 'line-width': 4 },
    })
    map.addLayer({
      id: `drawn-${tr.id}-inferred`,
      type: 'line',
      source: 'drawn',
      filter: ['all', ['==', ['get', 'pod'], tr.id], ['==', ['get', 'inferred'], true]],
      layout: { 'line-join': 'round', visibility: vis(drawn(tr.id)) },
      paint: { 'line-color': tr.color, 'line-width': 2, 'line-dasharray': [2, 2] },
    })
    added.push(...trackLayers(tr.id))
  }
  map.setFilter('glow', idIn(shownIds(s)))
  map.setPaintProperty('glow', 'line-color', trackColor(s.tracks))
  setTime(map, s, t)
  return added
}

/** The path drawn so far this season, and the dots of the season at t. */
export function setTime(map: MLMap, s: Pick<DrawState, 'tracks' | 'nodes' | 'hidden'>, t: number) {
  const ids = s.tracks.map((x) => x.id)
  ;(map.getSource('drawn') as GeoJSONSource).setData(drawnCollection(s.nodes, ids, t, seasonStart(t)))
  const shown = shownIds(s)
  map.setFilter('dots', dotsFilter(t, shown))
  map.setFilter('halo', dotsFilter(t, shown))
}

/** One orca per track at its place at t, replacing the old ones; hidden while its path is off. */
export function placeMarkers(map: MLMap, MarkerCls: typeof Marker, markers: Map<string, Marker>, s: DrawState, t: number) {
  for (const m of markers.values()) m.remove()
  markers.clear()
  for (const tr of s.tracks) {
    const at = headAt(s.nodes[tr.id] ?? [], t)
    if (!at) continue
    const el = orcaEl(tr.color)
    el.hidden = !(s.styles.includes('path') && !s.hidden.includes(tr.id))
    markers.set(tr.id, new MarkerCls({ element: el }).setLngLat(at).addTo(map))
  }
}

/** Moves each orca to its place at t. */
export function moveMarkers(markers: Map<string, Marker>, s: Pick<DrawState, 'tracks' | 'nodes'>, t: number) {
  for (const tr of s.tracks) {
    const at = headAt(s.nodes[tr.id] ?? [], t)
    if (at) markers.get(tr.id)?.setLngLat(at)
  }
}

/**
 * The heat map as a density grid: the visible sightings in the ruler's season, counted in fixed
 * cells on the map's tile grid (about 1.6 km, the same at every zoom), in a blue ramp. The grid
 * covers the view: empty cells show a faint blue, busier cells are brighter. Cells touch, no outline.
 * Returns a drawer that skips a redraw when the season and the cells in view are unchanged.
 */
export function cellsDrawer() {
  let drawn = ''
  return (map: MLMap, s: DrawState, t: number, force = false) => {
    const view = viewOf(map)
    // empty cells across the view, unless zoomed so far out that there would be too many
    const fill = cellCount(view, GRID_LEVEL) <= MAX_EMPTY_CELLS
    const key = `${seasonOf(t)}|${fill ? cellRange(view, GRID_LEVEL).join(',') : ''}`
    if (!force && drawn === key) return
    drawn = key
    const shown = shownIds(s)
    const months = seasonMonths(t)
    const pts = s.sightings.features
      .filter((f) => months.includes(f.properties.m) && (f.properties.pod === null || shown.includes(f.properties.pod)))
      .map((f) => f.geometry.coordinates as [number, number])
    const { cells, max } = densityGrid(pts, GRID_LEVEL, fill ? view : undefined)
    ;(map.getSource('cells') as GeoJSONSource).setData(cells)
    const [none, low, mid, high, top] = heatStops(s.colors.heat)
    map.setPaintProperty('cells', 'fill-color', [
      'case', ['==', ['get', 'n'], 0], none,
      ['interpolate', ['linear'], ['get', 'n'],
        1, low, Math.max(2, max * 0.35), mid, Math.max(3, max * 0.75), high, Math.max(4, max), top],
    ] as unknown as ExpressionSpecification)
  }
}

/** a tap needs some slack around a 4px dot */
const PICK_SLOP = 6

/** The shown dot nearest a point on the map, if one is within a tap of it. */
export function dotNear(map: MLMap, pt: { x: number; y: number }): MapGeoJSONFeature | undefined {
  if (!map.getLayer('dots') || map.getLayoutProperty('dots', 'visibility') === 'none') return undefined
  const hit = map.queryRenderedFeatures(
    [
      [pt.x - PICK_SLOP, pt.y - PICK_SLOP],
      [pt.x + PICK_SLOP, pt.y + PICK_SLOP],
    ],
    { layers: ['dots'] },
  )
  const d = (g: MapGeoJSONFeature) => {
    const q = map.project((g.geometry as GeoJSON.Point).coordinates as [number, number])
    return (q.x - pt.x) ** 2 + (q.y - pt.y) ** 2
  }
  return hit.sort((a, b) => d(a) - d(b))[0]
}
