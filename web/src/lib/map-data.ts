import type { FeatureCollection, Point } from 'geojson'
import type { Station } from './data'
import { classify, PIN_COLOR } from './status'

export interface PinProps {
  id: number
  color: string
  label: string
}

/** One point per station that has coordinates; stations without them stay list-only. */
export function stationsToGeoJSON(stations: Station[]): FeatureCollection<Point, PinProps> {
  return {
    type: 'FeatureCollection',
    features: stations
      .filter((s): s is Station & { lat: number; lng: number } => s.lat !== null && s.lng !== null)
      .map((s) => ({
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [s.lng, s.lat] },
        properties: { id: s.id, color: PIN_COLOR[classify(s.latest)], label: String(s.latest.bikes) },
      })),
  }
}

export type Bounds = [[number, number], [number, number]] // [[west, south], [east, north]]

const percentile = (sorted: number[], p: number) => sorted[Math.round(p * (sorted.length - 1))]!

/**
 * Bounds of the dense core: lng/lat trimmed to the 5th..95th percentile so far outliers do not
 * shrink the city. Tiny sets (< 10 points) use the full extent. Outliers stay reachable by zooming out.
 */
export function coreBounds(points: [number, number][], lo = 0.05, hi = 0.95): Bounds | null {
  if (points.length === 0) return null
  const lngs = points.map((p) => p[0]).sort((a, b) => a - b)
  const lats = points.map((p) => p[1]).sort((a, b) => a - b)
  const [l, h] = points.length < 10 ? [0, 1] : [lo, hi]
  return [
    [percentile(lngs, l), percentile(lats, l)],
    [percentile(lngs, h), percentile(lats, h)],
  ]
}

export const SELECT_MIN_ZOOM = 13
export const SELECT_MAX_ZOOM = 15

/** Zoom used when a station is selected: keep the current zoom but stay between 13 and 15. */
export const clampZoom = (current: number, min = SELECT_MIN_ZOOM, max = SELECT_MAX_ZOOM) =>
  Math.min(max, Math.max(min, current))

/** Extra map padding so the selected pin is not hidden behind the mobile bottom sheet, which is at most 65% of the viewport (the desktop panel is a layout column). */
export function selectionPadding(isDesktop: boolean, mapHeight: number) {
  return { top: 0, left: 0, right: 0, bottom: isDesktop ? 0 : Math.round(mapHeight * 0.65) }
}
