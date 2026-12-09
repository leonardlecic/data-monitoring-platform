import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { stations } from '@/test-fixtures'

// A fake map that behaves like maplibre where it matters: setStyle wipes sources/layers and
// fires 'style.load' again, so the re-adding logic is really exercised.
const h = vi.hoisted(() => {
  const handlers: Record<string, ((e?: unknown) => void)[]> = {}
  const sources = new Map<string, { setData: (d: unknown) => void }>()
  const layers = new Map<string, unknown>()
  const calls: string[] = []
  const setData = vi.fn((d: unknown) => void calls.push(`setData:${(d as { features: unknown[] }).features.length}`))
  const key = (ev: string, layer?: unknown) => (typeof layer === 'string' ? `${ev}:${layer}` : Array.isArray(layer) ? `${ev}:${layer.join(',')}` : ev)
  const fire = () => {
    handlers['style.load']?.forEach((f) => f())
    const once = handlers['once:style.load'] ?? []
    handlers['once:style.load'] = []
    once.forEach((f) => f())
  }
  const map = {
    on: vi.fn((ev: string, a: unknown, b?: unknown) => {
      const k = key(ev, typeof a === 'function' ? undefined : a)
      ;(handlers[k] ??= []).push((b ?? a) as () => void)
    }),
    once: vi.fn((ev: string, fn: () => void) => void (handlers[`once:${ev}`] ??= []).push(fn)),
    addControl: vi.fn(),
    addSource: vi.fn((id: string) => {
      calls.push(`addSource:${id}`)
      sources.set(id, { setData })
    }),
    addLayer: vi.fn((l: { id: string }) => {
      calls.push(`addLayer:${l.id}`)
      layers.set(l.id, l)
    }),
    getSource: vi.fn((id: string) => sources.get(id)),
    getLayer: vi.fn((id: string) => layers.get(id)),
    setStyle: vi.fn((...args: unknown[]) => {
      void args
      sources.clear()
      layers.clear()
      fire()
    }),
    setFilter: vi.fn(),
    isStyleLoaded: vi.fn(() => sources.size > 0),
    fitBounds: vi.fn(),
    easeTo: vi.fn(),
    getZoom: vi.fn(() => 11),
    getContainer: vi.fn(() => ({ clientHeight: 600 })),
    getCanvas: vi.fn(() => ({ style: {} as Record<string, string> })),
    resize: vi.fn(),
    remove: vi.fn(),
  }
  return { handlers, sources, layers, calls, map, setData, fire, ctor: vi.fn() }
})

vi.mock('maplibre-gl', () => ({
  Map: function (opts: unknown) { h.ctor(opts); return h.map },
  setWorkerUrl: vi.fn(),
  AttributionControl: function () {},
  NavigationControl: function () {},
}))
vi.mock('maplibre-gl/dist/maplibre-gl.css', () => ({}))

import MapView from './map-view'

const fireStyleLoad = () => h.fire()
const noop = () => {}

beforeEach(() => {
  vi.clearAllMocks()
  h.map.isStyleLoaded.mockImplementation(() => h.sources.size > 0)
  h.map.getZoom.mockReturnValue(11)
  h.sources.clear()
  h.layers.clear()
  h.calls.length = 0
  for (const k of Object.keys(h.handlers)) delete h.handlers[k]
})

describe('MapView', () => {
  it('uses the theme basemap, exposes a labelled region and reports pin clicks', () => {
    const onSelect = vi.fn()
    render(<MapView stations={stations} selectedId={null} theme="dark" basemap="classic" onSelect={onSelect} />)
    expect(h.ctor.mock.calls[0]![0]).toMatchObject({ style: expect.stringContaining('dark-matter'), maxZoom: 18 })
    expect(screen.getByRole('region', { name: /Karta stanica/ })).toBeInTheDocument()
    h.handlers['click:pins,pins-selected']![0]!({ features: [{ properties: { id: 2 } }] })
    expect(onSelect).toHaveBeenCalledWith(2)
  })

  it('adds the source before the layers once the style has loaded', () => {
    render(<MapView stations={stations} selectedId={null} theme="light" onSelect={noop} />)
    fireStyleLoad()
    expect(h.calls.filter((c) => c.startsWith('add'))).toEqual([
      'addSource:stations', 'addSource:stations-labels', 'addLayer:pins-halo', 'addLayer:pins', 'addLayer:pin-labels',
      'addLayer:pins-selected-halo', 'addLayer:pins-selected', 'addLayer:pin-labels-selected',
    ])
  })

  it('keeps count labels in their own source so pins never wait for glyph files', () => {
    render(<MapView stations={stations} selectedId={1} theme="light" onSelect={noop} />)
    fireStyleLoad()
    const src = (id: string) => (h.layers.get(id) as { source: string }).source
    for (const id of ['pins-halo', 'pins', 'pins-selected-halo', 'pins-selected']) expect(src(id)).toBe('stations')
    for (const id of ['pin-labels', 'pin-labels-selected']) expect(src(id)).toBe('stations-labels')
  })

  it('hides bike counts when zoomed out but never for the selected pin', () => {
    render(<MapView stations={stations} selectedId={1} theme="light" onSelect={noop} />)
    fireStyleLoad()
    const labels = h.layers.get('pin-labels') as { minzoom: number }
    expect(labels.minzoom).toBeGreaterThanOrEqual(12)
    expect((h.layers.get('pin-labels-selected') as { minzoom?: number }).minzoom).toBeUndefined()
    expect((h.layers.get('pins-selected') as { filter: unknown[] }).filter).toEqual(['==', ['get', 'id'], 1])
  })

  it('re-adds source and layers after a theme switch wipes the style', () => {
    const { rerender } = render(<MapView stations={stations} selectedId={null} theme="light" basemap="classic" onSelect={noop} />)
    fireStyleLoad()
    h.calls.length = 0
    rerender(<MapView stations={stations} selectedId={null} theme="dark" basemap="classic" onSelect={noop} />)
    expect(h.map.setStyle).toHaveBeenCalledWith(expect.stringContaining('dark-matter'), { diff: false })
    expect(h.calls).toContain('addSource:stations')
    expect(h.calls.filter((c) => c.startsWith('addLayer'))).toHaveLength(6)
    expect(h.calls.indexOf('addSource:stations')).toBeLessThan(h.calls.indexOf('addLayer:pins'))
  })

  it('does not swap the style when the theme did not change', () => {
    const { rerender } = render(<MapView stations={stations} selectedId={null} theme="light" onSelect={noop} />)
    rerender(<MapView stations={stations} selectedId={null} theme="light" onSelect={noop} />)
    expect(h.map.setStyle).not.toHaveBeenCalled()
  })

  it('starts on satellite imagery with a labels overlay and full attribution by default', () => {
    render(<MapView stations={stations} selectedId={null} theme="dark" onSelect={noop} />)
    const style = h.ctor.mock.calls[0]![0].style
    expect(typeof style).toBe('object')
    expect(style.sources.imagery.tiles[0]).toContain('World_Imagery/MapServer/tile/{z}/{y}/{x}')
    expect(style.sources['imagery-places'].tiles[0]).toContain('World_Boundaries_and_Places')
    expect(style.sources.imagery.attribution).toContain('Esri')
    expect(style.sources.imagery.attribution).toContain('OpenStreetMap')
    expect(style.glyphs).toContain('{fontstack}') // pin counts are symbol text and need glyphs
  })

  it('satellite ignores the UI theme: switching light <-> dark does not reload the style', () => {
    const { rerender } = render(<MapView stations={stations} selectedId={null} theme="light" onSelect={noop} />)
    rerender(<MapView stations={stations} selectedId={null} theme="dark" onSelect={noop} />)
    expect(h.map.setStyle).not.toHaveBeenCalled()
  })

  it('switching satellite -> classic -> satellite re-adds pins, selection filter and keeps fit/zoom behaviour', () => {
    const p = { stations, theme: 'light' as const, onSelect: noop }
    const { rerender } = render(<MapView {...p} selectedId={2} />)
    fireStyleLoad()
    expect(h.map.fitBounds).toHaveBeenCalledTimes(1)
    for (const next of ['classic', 'satellite'] as const) {
      h.calls.length = 0
      rerender(<MapView {...p} selectedId={2} basemap={next} />)
      expect(h.map.setStyle).toHaveBeenLastCalledWith(next === 'classic' ? expect.stringContaining('positron') : expect.objectContaining({ version: 8 }), { diff: false })
      expect(h.calls[0]).toBe('addSource:stations')
      expect(h.calls.filter((c) => c.startsWith('addLayer'))).toHaveLength(6)
      expect((h.layers.get('pins-selected') as { filter: unknown[] }).filter).toEqual(['==', ['get', 'id'], 2])
      expect((h.layers.get('pins-selected-halo') as { filter: unknown[] }).filter).toEqual(['==', ['get', 'id'], 2])
    }
    expect(h.map.fitBounds).toHaveBeenCalledTimes(1) // not re-fitted after a basemap switch
    expect(h.sources.size).toBe(2) // old basemap sources were dropped with the old style
  })

  it('draws a dark halo under pins and a white outline of about 2px', () => {
    render(<MapView stations={stations} selectedId={null} theme="light" onSelect={noop} />)
    fireStyleLoad()
    const names = [...h.layers.keys()]
    expect(names.indexOf('pins-halo')).toBeLessThan(names.indexOf('pins'))
    const pins = h.layers.get('pins') as { paint: Record<string, unknown> }
    expect(pins.paint['circle-stroke-color']).toBe('#ffffff')
    expect(JSON.stringify(pins.paint['circle-stroke-width'])).toContain('2')
  })

  it('sets data on the source (only stations with coordinates) and fits the core once', () => {
    const { rerender } = render(<MapView stations={stations} selectedId={null} theme="light" onSelect={noop} />)
    fireStyleLoad()
    expect(h.setData).toHaveBeenCalledWith(expect.objectContaining({ type: 'FeatureCollection' }))
    expect(h.calls).toContain('setData:4')
    expect(h.map.fitBounds).toHaveBeenCalledTimes(1)
    rerender(<MapView stations={[...stations]} selectedId={null} theme="light" onSelect={noop} />)
    expect(h.map.fitBounds).toHaveBeenCalledTimes(1)
  })

  it('updates the selection filter and eases to a clamped zoom with bottom padding on mobile', () => {
    const { rerender } = render(<MapView stations={stations} selectedId={null} theme="light" onSelect={noop} isDesktop={false} />)
    fireStyleLoad()
    h.map.setFilter.mockClear()
    h.map.easeTo.mockClear()
    rerender(<MapView stations={stations} selectedId={2} theme="light" onSelect={noop} isDesktop={false} />)
    expect(h.map.setFilter).toHaveBeenCalledWith('pins-selected', ['==', ['get', 'id'], 2])
    expect(h.map.setFilter).toHaveBeenCalledWith('pin-labels-selected', ['==', ['get', 'id'], 2])
    const opts = h.map.easeTo.mock.calls[0]![0]
    expect(opts.zoom).toBe(13) // current 11 clamps up to 13, never street level
    expect(opts.padding.bottom).toBe(390)
    expect(opts.center).toEqual([15.97, 45.8])
  })

  describe('tiles still loading (isStyleLoaded() is false although style.load already fired)', () => {
    it('still sets the data and fits when stations arrive after style.load', () => {
      const { rerender } = render(<MapView stations={[]} selectedId={null} theme="light" onSelect={noop} />)
      fireStyleLoad()
      h.map.isStyleLoaded.mockReturnValue(false) // satellite tiles pending
      h.map.fitBounds.mockClear()
      h.calls.length = 0
      rerender(<MapView stations={stations} selectedId={null} theme="light" onSelect={noop} />)
      expect(h.calls).toContain('setData:4')
      expect(h.map.fitBounds).toHaveBeenCalledTimes(1)
    })

    it('still applies the selection filter and centres on the station', () => {
      const { rerender } = render(<MapView stations={stations} selectedId={null} theme="light" onSelect={noop} />)
      fireStyleLoad()
      h.map.isStyleLoaded.mockReturnValue(false)
      h.map.setFilter.mockClear()
      h.map.easeTo.mockClear()
      rerender(<MapView stations={stations} selectedId={2} theme="light" onSelect={noop} />)
      expect(h.map.setFilter).toHaveBeenCalledWith('pins-selected', ['==', ['get', 'id'], 2])
      expect(h.map.easeTo).toHaveBeenCalled()
    })

    it('after a basemap switch with pending tiles the pins, filter and data are back', () => {
      const { rerender } = render(<MapView stations={stations} selectedId={2} theme="light" onSelect={noop} />)
      fireStyleLoad()
      h.map.isStyleLoaded.mockReturnValue(false)
      h.calls.length = 0
      rerender(<MapView stations={stations} selectedId={2} theme="light" basemap="classic" onSelect={noop} />)
      expect(h.calls).toContain('addSource:stations')
      expect(h.sources.has('stations')).toBe(true)
      expect((h.layers.get('pins-selected') as { filter: unknown[] }).filter).toEqual(['==', ['get', 'id'], 2])
      rerender(<MapView stations={[...stations, ...stations.slice(0, 1)]} selectedId={2} theme="light" basemap="classic" onSelect={noop} />)
      expect(h.setData).toHaveBeenCalled()
    })
  })

  it('stations and selection that arrive BEFORE style.load are applied once it fires', () => {
    h.map.isStyleLoaded.mockReturnValue(false)
    render(<MapView stations={stations} selectedId={2} theme="light" onSelect={noop} />)
    expect(h.map.fitBounds).not.toHaveBeenCalled() // nothing to apply to yet
    fireStyleLoad()
    expect(h.calls).toContain('addSource:stations')
    expect(h.map.fitBounds).toHaveBeenCalledTimes(1)
    expect((h.layers.get('pins-selected') as { filter: unknown[] }).filter).toEqual(['==', ['get', 'id'], 2])
    expect(h.map.easeTo).toHaveBeenCalled()
  })

  it('does not pad on desktop and does not zoom in beyond 15', () => {
    h.map.getZoom.mockReturnValue(18)
    const { rerender } = render(<MapView stations={stations} selectedId={null} theme="light" onSelect={noop} />)
    fireStyleLoad()
    h.map.easeTo.mockClear()
    rerender(<MapView stations={stations} selectedId={2} theme="light" onSelect={noop} />)
    const opts = h.map.easeTo.mock.calls[0]![0]
    expect(opts.zoom).toBe(15)
    expect(opts.padding.bottom).toBe(0)
  })

  it('removes the map on unmount', () => {
    render(<MapView stations={stations} selectedId={null} theme="light" onSelect={noop} />).unmount()
    expect(h.map.remove).toHaveBeenCalled()
  })
})
