import type { IControl, Map as MLMap } from 'maplibre-gl'

/** The map zoom as shown: one decimal place. */
export const zoomLabel = (z: number) => z.toFixed(1)

/** A map control that shows the current zoom level, placed under the zoom buttons. */
export class ZoomLevelControl implements IControl {
  private el?: HTMLDivElement
  private map?: Pick<MLMap, 'getZoom' | 'on' | 'off'>
  private readonly update = () => {
    if (!this.el || !this.map) return
    const z = zoomLabel(this.map.getZoom())
    this.el.lastElementChild!.textContent = z
    this.el.setAttribute('aria-label', `Zoom level ${z}`)
  }

  onAdd(map: MLMap): HTMLElement {
    this.map = map
    const el = document.createElement('div')
    el.className = 'maplibregl-ctrl maplibregl-ctrl-group zoom-level'
    el.setAttribute('role', 'img')
    const label = document.createElement('span')
    label.className = 'k'
    label.textContent = 'Zoom'
    label.setAttribute('aria-hidden', 'true')
    const value = document.createElement('span')
    value.className = 'v'
    value.setAttribute('aria-hidden', 'true')
    el.append(label, value)
    this.el = el
    this.update()
    map.on('zoom', this.update)
    return el
  }

  onRemove(): void {
    this.map?.off('zoom', this.update)
    this.el?.remove()
    this.el = undefined
    this.map = undefined
  }
}
