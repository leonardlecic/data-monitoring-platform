import { describe, expect, it, vi } from 'vitest'
import { BAJS_CITY_UID, fetchLive, LiveError, MAX_COUNT, mergeLatest, parseLive, type LiveSnapshot } from './live'
import { stations } from '@/test-fixtures'

const place = (over: Record<string, unknown> = {}) => ({
  uid: 1, name: 'A', spot: true, bikes_available_to_rent: 4, free_racks: 7, maintenance: false, ...over,
})
const feed = (places: unknown[], cityUid: number = BAJS_CITY_UID) => ({
  countries: [{ domain: 'hd', cities: [{ uid: cityUid, places }] }],
})

describe('parseLive', () => {
  it('reads bikes, free racks and the maintenance flag by station uid', () => {
    const m = parseLive(feed([place(), place({ uid: 2, bikes_available_to_rent: 0, free_racks: null, maintenance: true })]))
    expect(m.get(1)).toEqual({ bikes: 4, racks: 7, maintenance: false })
    expect(m.get(2)).toEqual({ bikes: 0, racks: null, maintenance: true })
  })
  it('treats a missing free_racks as null (like the collector)', () => {
    const p = place()
    delete (p as Record<string, unknown>).free_racks
    expect(parseLive(feed([p])).get(1)?.racks).toBeNull()
  })
  it('skips places that are not stations (spot false)', () => {
    expect(parseLive(feed([place(), place({ uid: 2, spot: false })])).has(2)).toBe(false)
  })
  it('rejects bad places one by one, not the whole feed', () => {
    const m = parseLive(feed([
      place({ uid: 10 }),
      place({ uid: 11, bikes_available_to_rent: -1 }),
      place({ uid: 12, bikes_available_to_rent: '3' }),
      place({ uid: 13, bikes_available_to_rent: 2.5 }),
      place({ uid: 14, bikes_available_to_rent: NaN }),
      place({ uid: 15, bikes_available_to_rent: MAX_COUNT + 1 }),
      place({ uid: 16, free_racks: -3 }),
      place({ uid: 17, free_racks: 'x' }),
      place({ uid: 18, maintenance: 'false' }),
      place({ uid: 19, maintenance: undefined }),
      place({ uid: 0 }),
      place({ uid: -5 }),
      place({ uid: '20' }),
      place({ uid: 1e21 }),
      null,
      'text',
      [],
    ]))
    expect([...m.keys()]).toEqual([10])
  })
  it('accepts the boundary values 0 and the maximum', () => {
    const m = parseLive(feed([place({ uid: 1, bikes_available_to_rent: 0, free_racks: 0 }), place({ uid: 2, bikes_available_to_rent: MAX_COUNT })]))
    expect(m.get(1)).toEqual({ bikes: 0, racks: 0, maintenance: false })
    expect(m.get(2)?.bikes).toBe(MAX_COUNT)
  })
  it('keeps the first of a repeated uid', () => {
    expect(parseLive(feed([place({ bikes_available_to_rent: 1 }), place({ bikes_available_to_rent: 9 })])).get(1)?.bikes).toBe(1)
  })
  it('throws LiveError for a wrong top-level shape, another city, no places or no valid station', () => {
    for (const bad of [null, 5, 'x', [], {}, { countries: {} }, { countries: [null, 3] }, { countries: [{ cities: 'x' }] }, feed([place()], 1), feed([]), feed([place({ uid: 0 })]), { countries: [{ cities: [{ uid: BAJS_CITY_UID, places: 'x' }] }] }]) {
      expect(() => parseLive(bad)).toThrow(LiveError)
    }
  })
})

describe('mergeLatest', () => {
  const live: LiveSnapshot = {
    fetchedAt: '2026-12-09T10:00:05.000Z',
    readings: new Map([[1, { bikes: 0, racks: 12, maintenance: false }], [999, { bikes: 5, racks: 5, maintenance: false }]]),
  }
  it('replaces only latest of stations present in the feed and keeps every statistic', () => {
    const out = mergeLatest(stations, live)
    const a = out.find((s) => s.id === 1)!
    const orig = stations.find((s) => s.id === 1)!
    expect(a.latest).toEqual({ capturedAt: live.fetchedAt, bikes: 0, racks: 12, maintenance: false })
    expect({ ...a, latest: orig.latest }).toEqual(orig) // name, coordinates, rates, samples untouched
    expect(out.find((s) => s.id === 2)).toBe(stations.find((s) => s.id === 2)) // not in the feed: same object
  })
  it('ignores unknown feed stations and does not mutate the input', () => {
    const before = JSON.stringify(stations)
    expect(mergeLatest(stations, live)).toHaveLength(stations.length)
    expect(JSON.stringify(stations)).toBe(before)
  })
  it('returns the original list without live data', () => {
    expect(mergeLatest(stations, null)).toBe(stations)
  })
  it('lets live maintenance override the snapshot flag', () => {
    const l: LiveSnapshot = { fetchedAt: live.fetchedAt, readings: new Map([[1, { bikes: 3, racks: null, maintenance: true }]]) }
    expect(mergeLatest(stations, l).find((s) => s.id === 1)!.latest).toMatchObject({ maintenance: true, racks: null })
  })
})

describe('fetchLive', () => {
  const ctrl = () => new AbortController().signal
  it('requests the feed without caching and parses it', async () => {
    const f = vi.fn(() => Promise.resolve(new Response(JSON.stringify(feed([place()])))))
    const m = await fetchLive(ctrl(), f as never)
    expect(m.size).toBe(1)
    expect(f).toHaveBeenCalledWith(expect.stringContaining('maps.nextbike.net/maps/nextbike-live.json?domains=hd'), expect.objectContaining({ cache: 'no-store' }))
  })
  it('rejects on HTTP errors, garbage and network failures', async () => {
    await expect(fetchLive(ctrl(), (() => Promise.resolve(new Response('x', { status: 503 }))) as never)).rejects.toThrow('503')
    await expect(fetchLive(ctrl(), (() => Promise.resolve(new Response('<html>'))) as never)).rejects.toThrow()
    await expect(fetchLive(ctrl(), (() => Promise.reject(new TypeError('offline'))) as never)).rejects.toThrow('offline')
  })
})
