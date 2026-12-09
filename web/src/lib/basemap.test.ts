import { describe, expect, it, vi } from 'vitest'
import { BASEMAP_KEY, loadBasemap, parseBasemap, satelliteStyle, saveBasemap, styleFor, styleKey } from './basemap'

describe('basemap storage', () => {
  it('defaults to satellite and falls back to it for invalid values', () => {
    expect(loadBasemap()).toBe('satellite')
    for (const v of ['hybrid', '', 'SATELLITE', null, 3]) expect(parseBasemap(v)).toBe('satellite')
    localStorage.setItem(BASEMAP_KEY, 'garbage')
    expect(loadBasemap()).toBe('satellite')
  })
  it('persists and reloads classic', () => {
    saveBasemap('classic')
    expect(localStorage.getItem(BASEMAP_KEY)).toBe('classic')
    expect(loadBasemap()).toBe('classic')
  })
  it('survives blocked storage (SecurityError on access) and throwing methods', () => {
    const spy = vi.spyOn(window, 'localStorage', 'get').mockImplementation(() => {
      throw new DOMException('denied', 'SecurityError')
    })
    expect(loadBasemap()).toBe('satellite')
    expect(() => saveBasemap('classic')).not.toThrow()
    spy.mockRestore()
    expect(loadBasemap({ getItem: () => { throw new Error('x') } })).toBe('satellite')
    expect(() => saveBasemap('classic', { setItem: () => { throw new Error('x') } })).not.toThrow()
  })
})

describe('styles', () => {
  it('satellite style: Esri imagery below Esri reference label overlays, with attribution', () => {
    const s = satelliteStyle()
    expect(s.layers.map((l) => l.id)).toEqual(['imagery', 'imagery-roads', 'imagery-places'])
    const src = s.sources.imagery as { tiles: string[]; tileSize: number; maxzoom: number; attribution: string }
    expect(src).toMatchObject({ tileSize: 256, maxzoom: 19 })
    expect(src.attribution).toBe('Imagery © Esri, Maxar, Earthstar Geographics, and the GIS User Community · Labels © Esri, HERE, Garmin, © OpenStreetMap contributors')
    for (const id of ['imagery-roads', 'imagery-places']) {
      expect((s.sources[id] as { tiles: string[] }).tiles[0]).toContain('server.arcgisonline.com/ArcGIS/rest/services/Reference/')
    }
  })
  it('satellite is theme independent; classic follows the theme', () => {
    expect(styleKey('satellite', 'light')).toBe(styleKey('satellite', 'dark'))
    expect(styleKey('classic', 'light')).not.toBe(styleKey('classic', 'dark'))
    expect(styleFor('classic', 'dark')).toContain('dark-matter')
    expect(styleFor('classic', 'light')).toContain('positron')
  })
})
