import type { ProfileEntry } from './data'
import { hourlySeries } from './stats'
import { fmtHour } from './format'

export const MIN_BUCKET_SAMPLES = 20
export const WINDOW_HOURS = 3

export interface Window {
  start: number // hour 0..23, the window wraps past midnight
  value: number
}

type Hour = { hour: number; n: number; value: number | null }

/**
 * Best contiguous window by a sample-weighted mean; hours with n < min or no value make a window invalid.
 * `hours` holds 48 entries: the 24 hours of the day, then the 24 hours that follow it, so a window that
 * starts late in the evening continues into the next day (the next weekday for a single-weekday view).
 * Ties keep the earliest start. If at most one window is valid, or all valid windows are equal, nothing
 * stands out and the result is null: a "best" time with nothing to compare against would be misleading
 * (QA L3, deliberately not shown).
 */
function bestWindow(hours: Hour[], len: number, min: number, better: (a: number, b: number) => boolean): Window | null {
  let best: Window | null = null
  const values: number[] = []
  for (let s = 0; s < 24; s++) {
    let sum = 0
    let w = 0
    let ok = true
    for (let k = 0; k < len; k++) {
      const h = hours[s + k]!
      if (h.value === null || h.n < min) {
        ok = false
        break
      }
      sum += h.value * h.n
      w += h.n
    }
    if (!ok) continue
    const v = sum / w
    values.push(v)
    if (!best || better(v, best.value)) best = { start: s, value: v }
  }
  if (!best || values.every((v) => Math.abs(v - values[0]!) < 1e-9)) return null
  return best
}

export interface BestTimes {
  mostBikes: Window | null
  mostEmpty: Window | null
}

/**
 * dow = null uses the whole week (windows wrap from 23 h to 0 h of the same averaged day); otherwise the
 * selected weekday (0 = Monday), and a window running past midnight takes its 0-1 h hours from the NEXT
 * weekday ((dow + 1) % 7, Sunday -> Monday), like expectedAt in stats.ts. Ties keep the earliest start.
 */
export function bestTimes(profile: ProfileEntry[], dow: number | null, min = MIN_BUCKET_SAMPLES): BestTimes {
  const series = [...hourlySeries(profile, dow), ...hourlySeries(profile, dow === null ? null : (dow + 1) % 7)]
  const bikes = bestWindow(series.map((h) => ({ hour: h.hour, n: h.n, value: h.avgBikes })), WINDOW_HOURS, min, (a, b) => a > b)
  const empty = bestWindow(series.map((h) => ({ hour: h.hour, n: h.n, value: h.emptyRate })), WINDOW_HOURS, min, (a, b) => a > b)
  return { mostBikes: bikes, mostEmpty: empty && empty.value > 0 ? empty : null }
}

const pad = (h: number) => fmtHour(h).slice(0, 2)
export const fmtWindow = (start: number, len = WINDOW_HOURS) => `${pad(start)}–${pad((start + len - 1) % 24)} h`

/** "Najviše bicikala: 07–09 h · Najčešće prazno: 17–19 h", or null when nothing can be said. */
export function bestTimeText(t: BestTimes): string | null {
  const parts = [
    t.mostBikes && `Najviše bicikala: ${fmtWindow(t.mostBikes.start)}`,
    t.mostEmpty && `Najčešće prazno: ${fmtWindow(t.mostEmpty.start)}`,
  ].filter(Boolean)
  return parts.length > 0 ? parts.join(' · ') : null
}
