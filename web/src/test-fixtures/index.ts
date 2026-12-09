import type { CityProfile, Meta, ProfileEntry, Station, StationDetail } from '@/lib/data'

export const meta: Meta = {
  version: '1.0.0',
  timezone: 'Europe/Zagreb',
  from: '2026-11-06T21:11:00+00:00',
  to: '2026-12-08T15:07:00+00:00',
  snapshots: 7401,
  stations: 5,
}

export function station(over: Partial<Station> & { id: number; name: string }): Station {
  return {
    lat: 45.8,
    lng: 15.97,
    latest: { capturedAt: '2026-12-08T15:07:00+00:00', bikes: 5, racks: 12, maintenance: false },
    emptyRate: 0.1,
    avgBikes: 4,
    maintenanceShare: 0,
    samples: 500,
    ...over,
  }
}

export const stations: Station[] = [
  station({ id: 1, name: 'ŠPANSKO', emptyRate: 0.4, samples: 900 }),
  station({ id: 2, name: 'Trg bana Jelačića', latest: { capturedAt: '2026-12-08T15:07:00+00:00', bikes: 0, racks: 10, maintenance: false }, emptyRate: 0.25, samples: 800 }),
  station({ id: 3, name: 'Đakovačka', latest: { capturedAt: '2026-12-08T15:07:00+00:00', bikes: 2, racks: null, maintenance: false }, emptyRate: 0.25, samples: 700 }),
  station({ id: 4, name: 'Sesvete terminal', latest: { capturedAt: '2026-12-08T15:07:00+00:00', bikes: 3, racks: 12, maintenance: true }, emptyRate: null, avgBikes: null, maintenanceShare: 1, samples: 0 }),
  station({ id: 5, name: 'Mali uzorak', emptyRate: 0.9, samples: 20, lat: null, lng: null }),
]

/** 168 profile rows; `fill` decides each row. */
export function profile(fill: (dow: number, hour: number) => Partial<ProfileEntry> = () => ({})): ProfileEntry[] {
  return Array.from({ length: 168 }, (_, i) => {
    const dow = Math.floor(i / 24)
    const hour = i % 24
    return { dow, hour, avgBikes: 4, emptyRate: 0.1, n: 10, ...fill(dow, hour) }
  })
}

export function detail(id = 1, name = 'ŠPANSKO'): StationDetail {
  return {
    id,
    name,
    profile: profile((dow, hour) => (dow === 0 && hour === 8 ? { avgBikes: 2, emptyRate: 0.5, n: 20 } : {})),
    history: [
      { t: '2026-12-07T10:00:00+01:00', bikes: 4, empty: 0, n: 6 },
      { t: '2026-12-07T11:00:00+01:00', bikes: 2.5, empty: 0.2, n: 6 },
    ],
  }
}

export function city(fill: (dow: number, hour: number) => Partial<CityProfile['profile'][number]> = () => ({})): CityProfile {
  return {
    stations: 200,
    profile: Array.from({ length: 168 }, (_, i) => {
      const dow = Math.floor(i / 24)
      const hour = i % 24
      return { dow, hour, emptyShare: 0.05, avgBikes: 14, n: 100, ...fill(dow, hour) }
    }),
  }
}

export function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })
}
