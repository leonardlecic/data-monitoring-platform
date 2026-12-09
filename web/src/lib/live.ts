// Live station state straight from the public Bajs (Nextbike) feed, read by the browser.
// The rules mirror the Python collector so live and collected values mean the same thing:
//   src/data_monitoring/collectors/bajs.py  (parse_stations: city uid, spot, uid, counts, maintenance)
//   scripts/fetch_station_geo.py            (feed URL and the "hd" domain)
// Keep the two in step. Unlike the collector, a bad place is skipped on its own instead of failing the
// whole feed, because a page refresh every minute should show everything that is still valid.
import type { Station } from './data'

export const LIVE_URL = 'https://maps.nextbike.net/maps/nextbike-live.json?domains=hd'
export const BAJS_CITY_UID = 1172
/** Sanity cap: a station never holds anywhere near this many bikes or racks. */
export const MAX_COUNT = 10_000

export interface LiveReading {
  bikes: number
  /** free_racks: free parking spaces (not the capacity); null when the feed has none. */
  racks: number | null
  maintenance: boolean
}

export interface LiveSnapshot {
  readings: ReadonlyMap<number, LiveReading>
  /** ISO time of the response (when the browser got it). */
  fetchedAt: string
}

export class LiveError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'LiveError'
  }
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const isCount = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= MAX_COUNT

/** One place -> reading, or null when it is not a usable station (same checks as the collector). */
function readPlace(place: unknown): [number, LiveReading] | null {
  if (!isRecord(place) || place.spot === false) return null
  const uid = place.uid
  if (typeof uid !== 'number' || !Number.isSafeInteger(uid) || uid <= 0) return null
  const bikes = place.bikes_available_to_rent
  if (!isCount(bikes)) return null
  const racks = place.free_racks ?? null
  if (racks !== null && !isCount(racks)) return null
  if (typeof place.maintenance !== 'boolean') return null
  return [uid, { bikes, racks, maintenance: place.maintenance }]
}

/** Readings by station id. Throws LiveError when the feed has the wrong shape or no usable station at all. */
export function parseLive(payload: unknown): Map<number, LiveReading> {
  const countries = isRecord(payload) ? payload.countries : null
  if (!Array.isArray(countries)) throw new LiveError('Neočekivan oblik odgovora (nema popisa država).')
  let places: unknown[] | null = null
  for (const country of countries) {
    if (!isRecord(country) || !Array.isArray(country.cities)) continue
    for (const city of country.cities) {
      if (isRecord(city) && city.uid === BAJS_CITY_UID && Array.isArray(city.places)) places = city.places
    }
  }
  if (places === null) throw new LiveError(`U odgovoru nema grada ${BAJS_CITY_UID}.`)
  const out = new Map<number, LiveReading>()
  for (const place of places) {
    const r = readPlace(place)
    if (r && !out.has(r[0])) out.set(r[0], r[1]) // a repeated uid keeps the first one, like the geo script
  }
  if (out.size === 0) throw new LiveError('U odgovoru nema ispravnih stanica.')
  return out
}

/**
 * Live values replace ONLY `latest` (bikes, free racks, maintenance, time) of stations present in the feed.
 * Statistics, profiles and history stay from the collected export; unknown feed stations are ignored.
 */
export function mergeLatest(stations: Station[], live: LiveSnapshot | null): Station[] {
  if (!live) return stations
  return stations.map((s) => {
    const r = live.readings.get(s.id)
    return r ? { ...s, latest: { capturedAt: live.fetchedAt, bikes: r.bikes, racks: r.racks, maintenance: r.maintenance } } : s
  })
}

/** Fetches and parses the feed; rejects on network errors, timeouts (via signal), HTTP errors and bad data. */
export async function fetchLive(signal: AbortSignal, fetchImpl: typeof fetch = fetch): Promise<Map<number, LiveReading>> {
  const res = await fetchImpl(LIVE_URL, { cache: 'no-store', signal })
  if (!res.ok) throw new LiveError(`HTTP ${res.status}`)
  return parseLive(await res.json())
}
