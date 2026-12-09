import { useEffect, useRef } from 'react'
import * as maplibregl from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'
import type { Station } from '@/lib/data'
import { clampZoom, coreBounds, selectionPadding, stationsToGeoJSON } from '@/lib/map-data'
import { blankStyle, BLANK_KEY, classicStyleUrl, fetchStyle, MAP_MAX_ZOOM, satelliteStyle, styleKey, type Basemap } from '@/lib/basemap'
import type { ResolvedTheme } from '@/lib/theme'

// Bundlers lose the default sibling-file worker lookup, so point maplibre at the emitted asset.
maplibregl.setWorkerUrl(workerUrl)

const SOURCE = 'stations'
// Same data, separate source for the count labels: a geojson tile that holds symbol layers waits for the
// glyph files, which would otherwise keep the circle pins invisible while a slow/blocked font server hangs.
const LABEL_SOURCE = 'stations-labels'
const NO_SELECTION = -1
const LABEL_MIN_ZOOM = 12.5
const SELECTED_LAYERS = ['pins-selected-halo', 'pins-selected', 'pin-labels-selected']

interface Props {
  stations: Station[]
  selectedId: number | null
  theme: ResolvedTheme
  basemap?: Basemap
  onSelect: (id: number) => void
  isDesktop?: boolean
  /** Changes whenever the map container is resized by layout (e.g. panel open/close). */
  layoutKey?: string
  /** The classic style could not be loaded (blocked/slow/failed): the map keeps what it shows. */
  onBasemapUnavailable?: () => void
}

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

export default function MapView({ stations, selectedId, theme, basemap = 'satellite', onSelect, isDesktop = true, layoutKey, onBasemapUnavailable }: Props) {
  const container = useRef<HTMLDivElement>(null)
  const mapRef = useRef<maplibregl.Map | null>(null)
  const latest = useRef({ stations, selectedId, onSelect, isDesktop })
  useEffect(() => {
    latest.current = { stations, selectedId, onSelect, isDesktop }
  })
  const fitted = useRef(false)
  // Satellite is an inline style and starts at once; the classic style is fetched first (see fetchStyle).
  const currentStyle = useRef(basemap === 'satellite' ? styleKey(basemap, theme) : BLANK_KEY)
  const styleRequest = useRef(0)
  const unavailable = useRef(onBasemapUnavailable)
  useEffect(() => {
    unavailable.current = onBasemapUnavailable
  })

  useEffect(() => {
    if (!container.current) return
    const map = new maplibregl.Map({
      container: container.current,
      style: basemap === 'satellite' ? satelliteStyle() : blankStyle(),
      maxZoom: MAP_MAX_ZOOM,
      center: [15.98, 45.81],
      zoom: 11,
      attributionControl: false,
      cooperativeGestures: false,
    })
    mapRef.current = map
    map.addControl(new maplibregl.AttributionControl({ compact: false }), 'bottom-left')
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right')

    const addLayers = () => {
      const { stations: st, selectedId: sel } = latest.current
      if (!map.getSource(SOURCE)) map.addSource(SOURCE, { type: 'geojson', data: stationsToGeoJSON(st) })
      if (!map.getSource(LABEL_SOURCE)) map.addSource(LABEL_SOURCE, { type: 'geojson', data: stationsToGeoJSON(st) })
      if (map.getLayer('pins')) return
      // Thin dark halo outside the white outline keeps pins legible on bright and busy imagery.
      map.addLayer({
        id: 'pins-halo',
        type: 'circle',
        source: SOURCE,
        paint: {
          'circle-color': 'rgba(0,0,0,0.5)',
          'circle-radius': ['interpolate', ['linear'], ['zoom'], 9, 5, 11, 6.5, 12.5, 11, 14, 14, 16, 17],
        },
      })
      map.addLayer({
        id: 'pins',
        type: 'circle',
        source: SOURCE,
        paint: {
          'circle-color': ['get', 'color'],
          'circle-radius': ['interpolate', ['linear'], ['zoom'], 9, 3, 11, 4.5, 12.5, 8, 14, 11, 16, 14],
          'circle-stroke-width': ['interpolate', ['linear'], ['zoom'], 9, 1.5, 12.5, 2],
          'circle-stroke-color': '#ffffff',
        },
      })
      // Bike counts only where pins are big enough to read; colour carries status when zoomed out.
      map.addLayer({
        id: 'pin-labels',
        type: 'symbol',
        source: LABEL_SOURCE,
        minzoom: LABEL_MIN_ZOOM,
        layout: {
          'text-field': ['get', 'label'],
          'text-font': ['Open Sans Bold', 'Noto Sans Regular'],
          'text-size': ['interpolate', ['linear'], ['zoom'], 12.5, 9, 14, 11, 16, 13],
          'text-allow-overlap': true,
          'text-ignore-placement': true,
        },
        paint: { 'text-color': '#ffffff' },
      })
      // The selected pin is always large, ringed and labelled, at any zoom.
      map.addLayer({
        id: 'pins-selected-halo',
        type: 'circle',
        source: SOURCE,
        filter: ['==', ['get', 'id'], sel ?? NO_SELECTION],
        paint: {
          'circle-color': '#ffffff',
          'circle-radius': ['interpolate', ['linear'], ['zoom'], 9, 15, 12.5, 18, 16, 23],
          // white ring with a dark outer halo: distinct from every status colour on any basemap
          'circle-stroke-width': 2.5,
          'circle-stroke-color': '#09090b',
        },
      })
      map.addLayer({
        id: 'pins-selected',
        type: 'circle',
        source: SOURCE,
        filter: ['==', ['get', 'id'], sel ?? NO_SELECTION],
        paint: {
          'circle-color': ['get', 'color'],
          'circle-radius': ['interpolate', ['linear'], ['zoom'], 9, 9, 12.5, 12, 16, 17],
          'circle-stroke-width': 3,
          'circle-stroke-color': '#ffffff',
        },
      })
      map.addLayer({
        id: 'pin-labels-selected',
        type: 'symbol',
        source: LABEL_SOURCE,
        filter: ['==', ['get', 'id'], sel ?? NO_SELECTION],
        layout: {
          'text-field': ['get', 'label'],
          'text-font': ['Open Sans Bold', 'Noto Sans Regular'],
          'text-size': 12,
          'text-allow-overlap': true,
          'text-ignore-placement': true,
        },
        paint: { 'text-color': '#ffffff' },
      })
    }

    map.on('style.load', addLayers)
    // A failing resource must never leave the map without pins: re-add them whenever possible.
    map.on('error', () => {
      try {
        addLayers()
      } catch {
        /* style not ready: style.load will add them */
      }
    })
    map.on('click', ['pins', 'pins-selected'], (e) => {
      const id = e.features?.[0]?.properties?.id as number | undefined
      if (id !== undefined) latest.current.onSelect(Number(id))
    })
    map.on('mouseenter', ['pins', 'pins-selected'], () => (map.getCanvas().style.cursor = 'pointer'))
    map.on('mouseleave', ['pins', 'pins-selected'], () => (map.getCanvas().style.cursor = ''))

    return () => {
      map.remove()
      mapRef.current = null
      fitted.current = false
    }
    // create the map once; later basemap/theme changes go through setStyle below
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Basemap or theme switch: load the new style from scratch (old sources/layers are dropped
  // with it); style.load then re-adds the pin source and layers.
  useEffect(() => {
    const map = mapRef.current
    const key = styleKey(basemap, theme)
    if (!map) return
    const request = ++styleRequest.current // also cancels a pending fetch when the user went back
    if (key === currentStyle.current) return
    if (basemap === 'satellite') {
      currentStyle.current = key
      map.setStyle(satelliteStyle(), { diff: false })
      return
    }
    // Classic: keep the current style (and the pins) until the new style JSON is really loaded.
    fetchStyle(classicStyleUrl(theme)).then(
      (style) => {
        if (request !== styleRequest.current || mapRef.current !== map) return
        currentStyle.current = key
        map.setStyle(style, { diff: false })
      },
      () => {
        if (request === styleRequest.current && mapRef.current === map) unavailable.current?.()
      },
    )
  }, [basemap, theme])

  // Data changes + one-time fit to all stations.
  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    const apply = () => {
      const src = map.getSource(SOURCE) as maplibregl.GeoJSONSource | undefined
      const data = stationsToGeoJSON(stations)
      src?.setData(data)
      ;(map.getSource(LABEL_SOURCE) as maplibregl.GeoJSONSource | undefined)?.setData(data)
      if (!fitted.current) {
        const pts = stationsToGeoJSON(stations).features.map((f) => f.geometry.coordinates as [number, number])
        const bounds = coreBounds(pts)
        if (bounds) {
          const pad = latest.current.isDesktop ? 48 : 24
          map.fitBounds(bounds, { padding: { top: latest.current.isDesktop ? pad : 72, bottom: pad, left: pad, right: pad }, duration: 0, maxZoom: 14 })
          fitted.current = true
        }
      }
    }
    // Gate on the real precondition (our source exists), not isStyleLoaded(): that is false while tiles
    // are still loading even though style.load already fired and will not fire again.
    if (map.getSource(SOURCE)) apply()
    else map.once('style.load', apply)
  }, [stations])

  // Selection ring + centre on the station (zoom stays within 13..15, padded clear of the bottom sheet).
  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    const apply = () => {
      for (const id of SELECTED_LAYERS) {
        if (map.getLayer(id)) map.setFilter(id, ['==', ['get', 'id'], selectedId ?? NO_SELECTION])
      }
      const s = stations.find((x) => x.id === selectedId)
      if (s && s.lat !== null && s.lng !== null) {
        map.resize()
        map.easeTo({
          center: [s.lng, s.lat],
          zoom: clampZoom(map.getZoom()),
          padding: selectionPadding(isDesktop, map.getContainer().clientHeight),
          duration: reducedMotion() ? 0 : 400,
        })
      } else {
        map.easeTo({ padding: selectionPadding(true, 0), duration: 0 })
      }
    }
    // Gate on the real precondition (our source exists), not isStyleLoaded(): that is false while tiles
    // are still loading even though style.load already fired and will not fire again.
    if (map.getSource(SOURCE)) apply()
    else map.once('style.load', apply)
    // centre only when the selection changes, not on every data refresh
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId])

  useEffect(() => {
    mapRef.current?.resize()
  }, [layoutKey])

  return <div ref={container} className="size-full" role="region" aria-label="Karta stanica. Popis stanica u bočnoj traci je tipkovnički dostupna zamjena." />
}
