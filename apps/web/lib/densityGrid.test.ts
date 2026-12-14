import { describe, expect, it } from 'vitest'
import { GRID_LEVEL, cellCount, cellRange, densityGrid } from './densityGrid'

describe('density grid', () => {
  it('is fixed at level 14, about 1.6 km cells here', () => {
    expect(GRID_LEVEL).toBe(14)
    const ring = densityGrid([[-123.1, 48.6]], GRID_LEVEL).cells.features[0]!.geometry.coordinates[0]!
    const km = (ring[1]![0]! - ring[0]![0]!) * 111.32 * Math.cos((48.6 * Math.PI) / 180)
    expect(km).toBeCloseTo(1.6, 1)
  })

  it('counts points per cell; the busiest cell sets max', () => {
    const { cells, max } = densityGrid([[-123.001, 48.001], [-123.002, 48.002], [-122.5, 48.5]], 10)
    expect(cells.features).toHaveLength(2)
    expect(cells.features.map((f) => f.properties.n).sort()).toEqual([1, 2])
    expect(max).toBe(2)
  })

  it('follows the map tiles: one level finer splits a cell into 4', () => {
    const a = densityGrid([[-123.1, 48.4]], 10).cells.features[0]!.geometry.coordinates[0]!
    const b = densityGrid([[-123.1, 48.4]], 11).cells.features[0]!.geometry.coordinates[0]!
    expect(b[1]![0]! - b[0]![0]!).toBeCloseTo((a[1]![0]! - a[0]![0]!) / 2)
    // the level-10 tile's west edge is on the tile grid: 360° / 1024 tiles
    expect(((a[0]![0]! + 180) / 360) * 1024).toBeCloseTo(Math.round(((a[0]![0]! + 180) / 360) * 1024))
  })

  it('covers the whole view, empty cells counted as 0', () => {
    const view: [number, number, number, number] = [-123.3, 48.3, -123.0, 48.5]
    const { cells, max } = densityGrid([[-123.15, 48.42], [-130, 40]], 10, view)
    const [x0, y0, x1, y1] = cellRange(view, 10)
    expect(cells.features).toHaveLength((x1 - x0 + 1) * (y1 - y0 + 1))
    expect(cells.features.filter((f) => f.properties.n === 0)).toHaveLength(cells.features.length - 1)
    expect(max).toBe(1)
  })

  it('counts the cells a view spans', () => {
    const view: [number, number, number, number] = [-123.3, 48.3, -123.0, 48.5]
    const [x0, y0, x1, y1] = cellRange(view, 12)
    expect(cellCount(view, 12)).toBe((x1 - x0 + 1) * (y1 - y0 + 1))
    expect(cellCount(view, 13)).toBeGreaterThan(cellCount(view, 12) * 3)
  })

  it('is empty with no points', () => {
    expect(densityGrid([], 10)).toEqual({ cells: { type: 'FeatureCollection', features: [] }, max: 0 })
  })
})
