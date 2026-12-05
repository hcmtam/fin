/**
 * Trackpad pinch arrives as a wheel event with ctrlKey set (Chrome, Firefox, Edge) or as
 * Safari's gesture events. Left alone, the browser zooms the whole page; we zoom the map instead.
 */

/** Map zoom levels per pixel of pinch wheel delta. */
const RATE = 0.01

export const isPinch = (e: Pick<WheelEvent, 'ctrlKey'>) => e.ctrlKey

/** Zoom after one pinch wheel event (deltaY < 0 spreads the fingers: zoom in). */
export function wheelPinchZoom(zoom: number, e: Pick<WheelEvent, 'deltaY' | 'deltaMode'>): number {
  const px = e.deltaMode === 1 ? e.deltaY * 40 : e.deltaY
  return zoom - px * RATE
}

/** Zoom during a Safari gesture: scale is relative to where the gesture started. */
export const gesturePinchZoom = (startZoom: number, scale: number) => startZoom + Math.log2(scale > 0 ? scale : 1)
