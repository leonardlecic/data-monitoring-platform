import { describe, expect, it, vi } from 'vitest'
import { BASEMAP_KEY, loadBasemap, parseBasemap, satelliteStyle, saveBasemap, styleKey, classicStyleUrl, blankStyle, fetchStyle } from './basemap'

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
    expect(classicStyleUrl('dark')).toContain('dark-matter')
    expect(classicStyleUrl('light')).toContain('positron')
  })
})

describe('fetchStyle (the classic style is fetched before it replaces the current one)', () => {
  const ok = (body: unknown, status = 200) => vi.fn(() => Promise.resolve(new Response(JSON.stringify(body), { status })))
  const style = { version: 8, sources: {}, layers: [] }

  it('returns a valid style', async () => {
    const f = ok(style)
    await expect(fetchStyle('u', 1000, f as never)).resolves.toEqual(style)
    expect(f).toHaveBeenCalledWith('u', expect.objectContaining({ signal: expect.any(AbortSignal) }))
  })
  it('rejects on HTTP errors, non-style JSON and network errors', async () => {
    await expect(fetchStyle('u', 1000, ok(style, 500) as never)).rejects.toThrow('500')
    await expect(fetchStyle('u', 1000, ok({ hello: 1 }) as never)).rejects.toThrow('not a map style')
    await expect(fetchStyle('u', 1000, ok({ version: 8 }) as never)).rejects.toThrow('not a map style')
    await expect(fetchStyle('u', 1000, vi.fn(() => Promise.reject(new TypeError('offline'))) as never)).rejects.toThrow('offline')
  })
  it('aborts a hung request after the timeout', async () => {
    vi.useFakeTimers()
    const hung = vi.fn((_u: string, init: RequestInit) => new Promise((_res, rej) => init.signal!.addEventListener('abort', () => rej(new DOMException('aborted', 'AbortError')))))
    const p = fetchStyle('u', 8000, hung as never)
    const assertion = expect(p).rejects.toThrow('aborted')
    await vi.advanceTimersByTimeAsync(8001)
    await assertion
    vi.useRealTimers()
  })
  it('has a blank fallback style that can hold pins and labels', () => {
    const b = blankStyle()
    expect(b.version).toBe(8)
    expect(b.glyphs).toContain('{fontstack}')
    expect(b.layers[0]?.type).toBe('background')
  })
})
