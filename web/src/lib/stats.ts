import type { CityEntry, ProfileEntry, Station } from './data'
import { classify, type Status } from './status'

export const MIN_SAMPLES = 100

export function rankEmpty(stations: Station[], minSamples = MIN_SAMPLES): Station[] {
  return stations
    .filter((s) => s.emptyRate !== null && s.samples >= minSamples)
    .sort(
      (a, b) =>
        (b.emptyRate ?? 0) - (a.emptyRate ?? 0) ||
        b.samples - a.samples ||
        a.name.localeCompare(b.name, 'hr'),
    )
}

export interface Summary {
  active: number
  empty: number
  maintenance: number
}

export function summarize(stations: Station[]): Summary {
  const s: Summary = { active: 0, empty: 0, maintenance: 0 }
  for (const st of stations) {
    const c: Status = classify(st.latest)
    if (c === 'maintenance') s.maintenance++
    else if (c === 'empty') s.empty++
    else s.active++ // active = with bikes (good or low), so the three counts partition all stations
  }
  return s
}

export interface Aggregate {
  avgBikes: number | null
  emptyRate: number | null
  n: number
}

function weighted(entries: ProfileEntry[], pick: (e: ProfileEntry) => number | null): number | null {
  let sum = 0
  let w = 0
  for (const e of entries) {
    const v = pick(e)
    if (v === null || e.n <= 0) continue
    sum += v * e.n
    w += e.n
  }
  return w > 0 ? sum / w : null
}

/** Sample-weighted aggregate (weights = n), not a mean of means. Entries with n = 0 or null values are ignored. */
export function aggregate(entries: ProfileEntry[]): Aggregate {
  return {
    avgBikes: weighted(entries, (e) => e.avgBikes),
    emptyRate: weighted(entries, (e) => e.emptyRate),
    n: entries.reduce((a, e) => a + Math.max(0, e.n), 0),
  }
}

/** 24 hourly aggregates for one weekday (0 = Monday) or, with dow = null, for the whole week. */
export function hourlySeries(profile: ProfileEntry[], dow: number | null): (Aggregate & { hour: number })[] {
  return Array.from({ length: 24 }, (_, hour) => ({
    hour,
    ...aggregate(profile.filter((e) => e.hour === hour && (dow === null || e.dow === dow))),
  }))
}

/**
 * Expected values for a weekday and an inclusive hour range. A range that crosses midnight
 * (from > to) continues on the next weekday, and Sunday wraps to Monday.
 */
export function expectedAt(profile: ProfileEntry[], dow: number, fromHour: number, toHour: number): Aggregate {
  const next = (dow + 1) % 7
  const picked = profile.filter((e) =>
    fromHour <= toHour
      ? e.dow === dow && e.hour >= fromHour && e.hour <= toHour
      : (e.dow === dow && e.hour >= fromHour) || (e.dow === next && e.hour <= toHour),
  )
  return aggregate(picked)
}

export interface CityHour {
  hour: number
  emptyShare: number | null
  avgBikes: number | null
  n: number
}

/** 24 hourly values for the whole city, sample-weighted over the chosen weekday or the whole week. */
export function cityHourly(profile: CityEntry[], dow: number | null): CityHour[] {
  return Array.from({ length: 24 }, (_, hour) => {
    const rows = profile.filter((e) => e.hour === hour && (dow === null || e.dow === dow))
    const w = (pick: (e: CityEntry) => number | null) => {
      let sum = 0
      let n = 0
      for (const e of rows) {
        const v = pick(e)
        if (v === null || e.n <= 0) continue
        sum += v * e.n
        n += e.n
      }
      return n > 0 ? sum / n : null
    }
    return { hour, emptyShare: w((e) => e.emptyShare), avgBikes: w((e) => e.avgBikes), n: rows.reduce((a, e) => a + Math.max(0, e.n), 0) }
  })
}
