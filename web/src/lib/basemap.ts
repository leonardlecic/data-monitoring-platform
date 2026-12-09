import type { StyleSpecification } from 'maplibre-gl'
import type { ResolvedTheme } from './theme'

export type Basemap = 'satellite' | 'classic'

export const BASEMAP_KEY = 'bajsui.basemap'
export const DEFAULT_BASEMAP: Basemap = 'satellite'
export const MAP_MAX_ZOOM = 18

export const SATELLITE_ATTRIBUTION =
  'Imagery © Esri, Maxar, Earthstar Geographics, and the GIS User Community · Labels © Esri, HERE, Garmin, © OpenStreetMap contributors'

const GLYPHS = 'https://basemaps.cartocdn.com/fonts/{fontstack}/{range}.pbf'

/** Esri World Imagery with Esri reference label overlays (places, roads) so names stay readable. No API key needed. */
export function satelliteStyle(): StyleSpecification {
  return {
    version: 8,
    glyphs: GLYPHS,
    sources: {
      imagery: {
        type: 'raster',
        tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'],
        tileSize: 256,
        maxzoom: 19,
        attribution: SATELLITE_ATTRIBUTION,
      },
      'imagery-places': {
        type: 'raster',
        tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}'],
        tileSize: 256,
        maxzoom: 19,
      },
      'imagery-roads': {
        type: 'raster',
        tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}'],
        tileSize: 256,
        maxzoom: 19,
      },
    },
    layers: [
      { id: 'imagery', type: 'raster', source: 'imagery' },
      { id: 'imagery-roads', type: 'raster', source: 'imagery-roads' },
      { id: 'imagery-places', type: 'raster', source: 'imagery-places' },
    ],
  }
}

const CLASSIC: Record<ResolvedTheme, string> = {
  light: 'https://basemaps.cartocdn.com/gl/positron-gl-style/style.json',
  dark: 'https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json',
}

/** Satellite looks the same in both UI themes; the classic map follows the theme. */
export const BLANK_KEY = 'blank'
export const styleKey = (b: Basemap, theme: ResolvedTheme): string => (b === 'satellite' ? 'satellite' : `classic-${theme}`)

/** URL of the CARTO vector style used for the classic map. */
export const classicStyleUrl = (theme: ResolvedTheme): string => CLASSIC[theme]

/** Plain background style: the map can always start (and keep its pins) before any basemap has loaded. */
export function blankStyle(): StyleSpecification {
  return { version: 8, glyphs: GLYPHS, sources: {}, layers: [{ id: 'background', type: 'background', paint: { 'background-color': '#e4e4e7' } }] }
}

export const STYLE_TIMEOUT_MS = 8000

/**
 * Fetches a vector style JSON ourselves so the map only swaps styles once the new one is really in hand:
 * handing maplibre a URL drops the old style (and our pins) immediately, and a slow or blocked style
 * server would leave the map without any style. Rejects on network error, non-2xx, bad JSON or timeout.
 */
export async function fetchStyle(url: string, timeoutMs = STYLE_TIMEOUT_MS, fetchImpl: typeof fetch = fetch): Promise<StyleSpecification> {
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), timeoutMs)
  try {
    const res = await fetchImpl(url, { signal: ctrl.signal })
    if (!res.ok) throw new Error(`style HTTP ${res.status}`)
    const json: unknown = await res.json()
    const s = json as Partial<StyleSpecification> | null
    if (!s || typeof s !== 'object' || s.version !== 8 || !Array.isArray(s.layers)) throw new Error('not a map style')
    return s as StyleSpecification
  } finally {
    clearTimeout(timer)
  }
}

export const parseBasemap = (raw: unknown): Basemap => (raw === 'classic' || raw === 'satellite' ? raw : DEFAULT_BASEMAP)

export function loadBasemap(storage?: Pick<Storage, 'getItem'>): Basemap {
  try {
    return parseBasemap((storage ?? localStorage).getItem(BASEMAP_KEY))
  } catch {
    return DEFAULT_BASEMAP
  }
}

export function saveBasemap(b: Basemap, storage?: Pick<Storage, 'setItem'>): void {
  try {
    ;(storage ?? localStorage).setItem(BASEMAP_KEY, b)
  } catch {
    /* storage blocked: the choice lasts for this session */
  }
}
