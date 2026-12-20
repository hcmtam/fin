import { describe, expect, it } from 'vitest'
import { ZoomLevelControl, zoomLabel } from './zoomLevel'

/** Just enough of a maplibre map: a zoom value and zoom listeners. */
function fakeMap(zoom: number) {
  const listeners = new Set<() => void>()
  return {
    getZoom: () => zoom,
    on: (_: 'zoom', f: () => void) => listeners.add(f),
    off: (_: 'zoom', f: () => void) => listeners.delete(f),
    zoomTo(z: number) {
      zoom = z
      listeners.forEach((f) => f())
    },
    listeners,
  }
}

describe('zoomLabel', () => {
  it('shows one decimal place', () => {
    expect(zoomLabel(9.2649)).toBe('9.3')
    expect(zoomLabel(5)).toBe('5.0')
    expect(zoomLabel(12.04)).toBe('12.0')
  })
})

describe('ZoomLevelControl', () => {
  it('shows the current zoom under a label, styled as a map control group', () => {
    const el = new ZoomLevelControl().onAdd(fakeMap(8.46) as never)
    expect(el.classList.contains('maplibregl-ctrl')).toBe(true)
    expect(el.classList.contains('maplibregl-ctrl-group')).toBe(true)
    expect(el.classList.contains('zoom-level')).toBe(true)
    expect(el.textContent).toBe('Zoom8.5')
    expect(el.getAttribute('aria-label')).toBe('Zoom level 8.5')
  })

  it('follows the map as it zooms', () => {
    const map = fakeMap(8)
    const el = new ZoomLevelControl().onAdd(map as never)
    map.zoomTo(10.27)
    expect(el.textContent).toBe('Zoom10.3')
    expect(el.getAttribute('aria-label')).toBe('Zoom level 10.3')
  })

  it('stops listening and leaves the page when removed', () => {
    const map = fakeMap(8)
    const ctl = new ZoomLevelControl()
    const el = ctl.onAdd(map as never)
    document.body.append(el)
    ctl.onRemove()
    expect(map.listeners.size).toBe(0)
    expect(el.isConnected).toBe(false)
  })
})
