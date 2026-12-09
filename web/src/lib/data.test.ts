import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  clearDetailCache, DataError, fetchCity, fetchMeta, parseCity, fetchStationDetail, fetchStations,
  parseMeta, parseStationDetail, parseStations,
} from './data'
import { city, detail, jsonResponse, meta, stations } from '@/test-fixtures'

const fetchMock = vi.fn()
beforeEach(() => {
  fetchMock.mockReset()
  clearDetailCache()
  vi.stubGlobal('fetch', fetchMock)
})
afterEach(() => vi.unstubAllGlobals())

const schemaError = (fn: () => unknown) => {
  try {
    fn()
  } catch (e) {
    expect(e).toBeInstanceOf(DataError)
    expect((e as DataError).kind).toBe('schema')
    return (e as DataError).message
  }
  throw new Error('expected a schema error')
}

describe('parseMeta', () => {
  it('accepts a valid meta', () => expect(parseMeta(meta)).toEqual(meta))
  it('rejects missing and mistyped fields', () => {
    expect(schemaError(() => parseMeta({ ...meta, to: undefined }))).toContain('meta.to')
    expect(schemaError(() => parseMeta({ ...meta, snapshots: '7401' }))).toContain('meta.snapshots')
    expect(schemaError(() => parseMeta(null))).toContain('meta')
    expect(schemaError(() => parseMeta([]))).toContain('meta')
  })
})

describe('parseStations', () => {
  it('accepts valid stations including null rates, null racks and null coordinates', () => {
    expect(parseStations({ stations })).toHaveLength(5)
  })
  it('accepts an empty stations list', () => expect(parseStations({ stations: [] })).toEqual([]))
  it('rejects a missing stations array', () => {
    schemaError(() => parseStations({}))
    schemaError(() => parseStations({ stations: 'x' }))
  })
  it('rejects wrong types with the failing path', () => {
    const bad = (patch: object) => ({ stations: [{ ...stations[0], ...patch }] })
    expect(schemaError(() => parseStations(bad({ id: '1' })))).toContain('stations[0].id')
    expect(schemaError(() => parseStations(bad({ name: 5 })))).toContain('.name')
    expect(schemaError(() => parseStations(bad({ emptyRate: 1.5 })))).toContain('.emptyRate')
    expect(schemaError(() => parseStations(bad({ samples: NaN })))).toContain('.samples')
    expect(schemaError(() => parseStations(bad({ latest: null })))).toContain('.latest')
    expect(schemaError(() => parseStations(bad({ latest: { ...stations[0]!.latest, bikes: 'a' } })))).toContain('latest.bikes')
    expect(schemaError(() => parseStations(bad({ latest: { ...stations[0]!.latest, maintenance: 1 } })))).toContain('maintenance')
  })
})

describe('parseStationDetail', () => {
  it('accepts valid detail', () => expect(parseStationDetail(detail()).profile).toHaveLength(168))
  it('rejects out-of-range dow/hour and bad history', () => {
    const d = detail()
    expect(schemaError(() => parseStationDetail({ ...d, profile: [{ ...d.profile[0], dow: 7 }] }))).toContain('dow')
    expect(schemaError(() => parseStationDetail({ ...d, profile: [{ ...d.profile[0], hour: 24 }] }))).toContain('hour')
    expect(schemaError(() => parseStationDetail({ ...d, history: [{ t: 'not a date', bikes: 1, empty: 0, n: 1 }] }))).toContain('history[0].t')
    schemaError(() => parseStationDetail({ ...d, history: undefined }))
  })
  it('allows null averages', () => {
    const d = detail()
    const out = parseStationDetail({ ...d, profile: [{ dow: 0, hour: 0, avgBikes: null, emptyRate: null, n: 0 }] })
    expect(out.profile[0]?.avgBikes).toBeNull()
  })
})

describe('fetchers', () => {
  it('fetches and validates meta from a relative data/ URL', async () => {
    fetchMock.mockResolvedValue(jsonResponse(meta))
    await expect(fetchMeta()).resolves.toEqual(meta)
    expect(String(fetchMock.mock.calls[0]?.[0])).toMatch(/data\/meta\.json$/)
    expect(String(fetchMock.mock.calls[0]?.[0])).not.toMatch(/^https?:/)
  })
  it('maps a 404 to an http DataError', async () => {
    fetchMock.mockResolvedValue(new Response('nope', { status: 404 }))
    await expect(fetchStations()).rejects.toMatchObject({ kind: 'http', status: 404 })
  })
  it('maps malformed JSON to a parse DataError', async () => {
    fetchMock.mockResolvedValue(new Response('{oops', { status: 200 }))
    await expect(fetchMeta()).rejects.toMatchObject({ kind: 'parse' })
  })
  it('maps a rejected fetch to a network DataError', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'))
    await expect(fetchMeta()).rejects.toMatchObject({ kind: 'network' })
  })
  it('maps schema violations to a schema DataError', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ stations: [{}] }))
    await expect(fetchStations()).rejects.toMatchObject({ kind: 'schema' })
  })
  it('caches station details and refetches after a failure', async () => {
    fetchMock.mockResolvedValueOnce(new Response('x', { status: 500 }))
    await expect(fetchStationDetail(1)).rejects.toMatchObject({ status: 500 })
    fetchMock.mockImplementation(() => Promise.resolve(jsonResponse(detail())))
    await fetchStationDetail(1)
    await fetchStationDetail(1)
    expect(fetchMock).toHaveBeenCalledTimes(2) // 1 failed + 1 successful, second success served from cache
  })
})

describe('city.json', () => {
  it('validates the contract', () => {
    expect(parseCity(city())).toEqual(city())
    expect(parseCity({ profile: [], stations: 0 }).profile).toEqual([])
  })
  it('allows null shares and rejects bad rows', () => {
    expect(parseCity(city(() => ({ emptyShare: null, avgBikes: null, n: 0 }))).profile[0]?.emptyShare).toBeNull()
    expect(schemaError(() => parseCity(null))).toContain('city')
    expect(schemaError(() => parseCity({ stations: 1 }))).toContain('profile')
    expect(schemaError(() => parseCity(city(() => ({ emptyShare: 2 }))))).toContain('emptyShare')
    expect(schemaError(() => parseCity(city(() => ({ hour: 25 }))))).toContain('hour')
    expect(schemaError(() => parseCity({ ...city(), stations: 'x' }))).toContain('stations')
  })
  it('fetchCity resolves to null on 404, bad JSON, bad schema and network failure instead of throwing', async () => {
    fetchMock.mockResolvedValueOnce(new Response('', { status: 404 }))
    await expect(fetchCity()).resolves.toBeNull()
    fetchMock.mockResolvedValueOnce(new Response('{x', { status: 200 }))
    await expect(fetchCity()).resolves.toBeNull()
    fetchMock.mockResolvedValueOnce(jsonResponse({ nope: 1 }))
    await expect(fetchCity()).resolves.toBeNull()
    fetchMock.mockRejectedValueOnce(new TypeError('x'))
    await expect(fetchCity()).resolves.toBeNull()
    fetchMock.mockResolvedValueOnce(jsonResponse(city()))
    await expect(fetchCity()).resolves.toMatchObject({ stations: 200 })
  })
})
