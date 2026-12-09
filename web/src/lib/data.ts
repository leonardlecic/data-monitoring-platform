// Typed data layer: every JSON file is untrusted and validated at the boundary.

export interface Meta {
  version: string
  timezone: string
  from: string
  to: string
  snapshots: number
  stations: number
}

export interface Latest {
  capturedAt: string
  bikes: number
  /** Free parking spaces reported by the feed (free_racks), NOT the station capacity. */
  racks: number | null
  maintenance: boolean
}

export interface Station {
  id: number
  name: string
  lat: number | null
  lng: number | null
  latest: Latest
  emptyRate: number | null
  avgBikes: number | null
  maintenanceShare: number
  samples: number
}

export interface ProfileEntry {
  dow: number
  hour: number
  avgBikes: number | null
  emptyRate: number | null
  n: number
}

export interface HistoryEntry {
  t: string
  bikes: number | null
  empty: number | null
  n: number
}

export interface StationDetail {
  id: number
  name: string
  profile: ProfileEntry[]
  history: HistoryEntry[]
}

export interface CityEntry {
  dow: number
  hour: number
  emptyShare: number | null
  avgBikes: number | null
  n: number
}

export interface CityProfile {
  profile: CityEntry[]
  stations: number
}

export type DataErrorKind = 'network' | 'http' | 'parse' | 'schema'

export class DataError extends Error {
  readonly kind: DataErrorKind
  readonly status?: number
  constructor(kind: DataErrorKind, message: string, status?: number) {
    super(message)
    this.name = 'DataError'
    this.kind = kind
    this.status = status
  }
}

type Obj = Record<string, unknown>

const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v)
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
const isInt = (v: unknown): v is number => isNum(v) && Number.isInteger(v)
const isStr = (v: unknown): v is string => typeof v === 'string'
const isNumOrNull = (v: unknown): v is number | null => v === null || isNum(v)
const isRate = (v: unknown): v is number => isNum(v) && v >= 0 && v <= 1
const isRateOrNull = (v: unknown): v is number | null => v === null || isRate(v)

function fail(path: string, expected: string): never {
  throw new DataError('schema', `Neispravan zapis podataka: ${path} (očekivano: ${expected})`)
}

function req<T>(o: Obj, key: string, guard: (v: unknown) => v is T, expected: string, path: string): T {
  const v = o[key]
  if (!guard(v)) fail(`${path}.${key}`, expected)
  return v
}

export function parseMeta(raw: unknown): Meta {
  if (!isObj(raw)) fail('meta', 'objekt')
  return {
    version: req(raw, 'version', isStr, 'tekst', 'meta'),
    timezone: req(raw, 'timezone', isStr, 'tekst', 'meta'),
    from: req(raw, 'from', isStr, 'tekst', 'meta'),
    to: req(raw, 'to', isStr, 'tekst', 'meta'),
    snapshots: req(raw, 'snapshots', isInt, 'cijeli broj', 'meta'),
    stations: req(raw, 'stations', isInt, 'cijeli broj', 'meta'),
  }
}

function parseStation(raw: unknown, i: number): Station {
  const p = `stations[${i}]`
  if (!isObj(raw)) fail(p, 'objekt')
  const latest = raw.latest
  if (!isObj(latest)) fail(`${p}.latest`, 'objekt')
  return {
    id: req(raw, 'id', isInt, 'cijeli broj', p),
    name: req(raw, 'name', isStr, 'tekst', p),
    lat: req(raw, 'lat', isNumOrNull, 'broj ili null', p),
    lng: req(raw, 'lng', isNumOrNull, 'broj ili null', p),
    latest: {
      capturedAt: req(latest, 'capturedAt', isStr, 'tekst', `${p}.latest`),
      bikes: req(latest, 'bikes', isInt, 'cijeli broj', `${p}.latest`),
      racks: req(latest, 'racks', (v): v is number | null => v === null || isInt(v), 'cijeli broj ili null', `${p}.latest`),
      maintenance: req(latest, 'maintenance', (v): v is boolean => typeof v === 'boolean', 'boolean', `${p}.latest`),
    },
    emptyRate: req(raw, 'emptyRate', isRateOrNull, 'udio 0..1 ili null', p),
    avgBikes: req(raw, 'avgBikes', isNumOrNull, 'broj ili null', p),
    maintenanceShare: req(raw, 'maintenanceShare', isRate, 'udio 0..1', p),
    samples: req(raw, 'samples', isInt, 'cijeli broj', p),
  }
}

export function parseStations(raw: unknown): Station[] {
  if (!isObj(raw) || !Array.isArray(raw.stations)) fail('stations', 'objekt s poljem stations')
  return raw.stations.map(parseStation)
}

function parseProfileEntry(raw: unknown, i: number): ProfileEntry {
  const p = `profile[${i}]`
  if (!isObj(raw)) fail(p, 'objekt')
  const dow = req(raw, 'dow', isInt, 'cijeli broj 0..6', p)
  const hour = req(raw, 'hour', isInt, 'cijeli broj 0..23', p)
  if (dow < 0 || dow > 6) fail(`${p}.dow`, 'cijeli broj 0..6')
  if (hour < 0 || hour > 23) fail(`${p}.hour`, 'cijeli broj 0..23')
  return {
    dow,
    hour,
    avgBikes: req(raw, 'avgBikes', isNumOrNull, 'broj ili null', p),
    emptyRate: req(raw, 'emptyRate', isRateOrNull, 'udio 0..1 ili null', p),
    n: req(raw, 'n', isInt, 'cijeli broj', p),
  }
}

function parseHistoryEntry(raw: unknown, i: number): HistoryEntry {
  const p = `history[${i}]`
  if (!isObj(raw)) fail(p, 'objekt')
  const t = req(raw, 't', isStr, 'tekst', p)
  if (Number.isNaN(Date.parse(t))) fail(`${p}.t`, 'ISO datum')
  return {
    t,
    bikes: req(raw, 'bikes', isNumOrNull, 'broj ili null', p),
    empty: req(raw, 'empty', isRateOrNull, 'udio 0..1 ili null', p),
    n: req(raw, 'n', isInt, 'cijeli broj', p),
  }
}

export function parseStationDetail(raw: unknown): StationDetail {
  if (!isObj(raw)) fail('station', 'objekt')
  if (!Array.isArray(raw.profile)) fail('station.profile', 'polje')
  if (!Array.isArray(raw.history)) fail('station.history', 'polje')
  return {
    id: req(raw, 'id', isInt, 'cijeli broj', 'station'),
    name: req(raw, 'name', isStr, 'tekst', 'station'),
    profile: raw.profile.map(parseProfileEntry),
    history: raw.history.map(parseHistoryEntry),
  }
}

export function parseCity(raw: unknown): CityProfile {
  if (!isObj(raw)) fail('city', 'objekt')
  if (!Array.isArray(raw.profile)) fail('city.profile', 'polje')
  return {
    stations: req(raw, 'stations', isInt, 'cijeli broj', 'city'),
    profile: raw.profile.map((e, i): CityEntry => {
      const p = `city.profile[${i}]`
      if (!isObj(e)) fail(p, 'objekt')
      const dow = req(e, 'dow', isInt, 'cijeli broj 0..6', p)
      const hour = req(e, 'hour', isInt, 'cijeli broj 0..23', p)
      if (dow < 0 || dow > 6) fail(`${p}.dow`, 'cijeli broj 0..6')
      if (hour < 0 || hour > 23) fail(`${p}.hour`, 'cijeli broj 0..23')
      return {
        dow,
        hour,
        emptyShare: req(e, 'emptyShare', isRateOrNull, 'udio 0..1 ili null', p),
        avgBikes: req(e, 'avgBikes', isNumOrNull, 'broj ili null', p),
        n: req(e, 'n', isInt, 'cijeli broj', p),
      }
    }),
  }
}

export function dataUrl(path: string): string {
  return `${import.meta.env.BASE_URL}data/${path}`
}

async function fetchJson<T>(path: string, parse: (raw: unknown) => T): Promise<T> {
  let res: Response
  try {
    res = await fetch(dataUrl(path), { cache: 'no-cache' })
  } catch {
    throw new DataError('network', 'Nije moguće dohvatiti podatke. Provjerite internetsku vezu.')
  }
  if (!res.ok) {
    throw new DataError('http', `Podaci nisu dostupni (HTTP ${res.status}).`, res.status)
  }
  let raw: unknown
  try {
    raw = await res.json()
  } catch {
    throw new DataError('parse', 'Datoteka s podacima nije ispravan JSON.')
  }
  return parse(raw)
}

export const fetchMeta = () => fetchJson('meta.json', parseMeta)
export const fetchStations = () => fetchJson('stations.json', parseStations)

/** Optional file: any failure (404, bad JSON, bad schema) just means "no city chart". */
export const fetchCity = (): Promise<CityProfile | null> => fetchJson('city.json', parseCity).catch(() => null)

const detailCache = new Map<number, Promise<StationDetail>>()

export function fetchStationDetail(id: number): Promise<StationDetail> {
  const cached = detailCache.get(id)
  if (cached) return cached
  const p = fetchJson(`stations/${id}.json`, parseStationDetail).catch((e: unknown) => {
    detailCache.delete(id) // let the retry button refetch
    throw e
  })
  detailCache.set(id, p)
  return p
}

export function clearDetailCache(): void {
  detailCache.clear()
}
