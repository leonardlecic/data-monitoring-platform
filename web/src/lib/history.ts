import type { HistoryEntry } from './data'

export interface HistoryPoint {
  ts: number
  bikes: number | null
  empty: number | null
  n: number
}

const HOUR = 3_600_000
const DAY = 24 * HOUR

/** Sorted points; after every gap longer than one hour a null point is inserted so a line chart breaks there. */
export function fillGaps(history: HistoryEntry[]): HistoryPoint[] {
  const pts = history
    .map((h) => ({ ts: Date.parse(h.t), bikes: h.bikes, empty: h.empty, n: h.n }))
    .sort((a, b) => a.ts - b.ts)
  const out: HistoryPoint[] = []
  pts.forEach((p, i) => {
    const prev = pts[i - 1]
    if (prev && p.ts - prev.ts > HOUR) out.push({ ts: prev.ts + HOUR, bikes: null, empty: null, n: 0 })
    out.push(p)
  })
  return out
}

export interface Period {
  from: string
  to: string
}

const spanOf = (history: HistoryEntry[]) => {
  const ts = history.map((h) => Date.parse(h.t)).filter((t) => !Number.isNaN(t))
  return ts.length === 0 ? null : { first: Math.min(...ts), last: Math.max(...ts) }
}

/**
 * "Cijelo razdoblje (N dana)" when the history covers >= 90% of the data period, otherwise
 * "Zadnjih N dana", with N taken from the real span of the points.
 */
export function historyTitle(history: HistoryEntry[], period?: Period): string {
  const sp = spanOf(history)
  if (!sp) return 'Povijest dostupnosti'
  const span = sp.last - sp.first
  const days = Math.max(1, Math.ceil(span / DAY))
  const total = period ? Date.parse(period.to) - Date.parse(period.from) : NaN
  if (days > 1 && total > 0 && span >= 0.9 * total) return `Cijelo razdoblje (${days} dana)`
  return days === 1 ? 'Zadnji dan' : `Zadnjih ${days} dana`
}

export type RangeChoice = '7' | '14' | 'all'

/** Range options worth offering: a fixed range is hidden when the history is not longer than it. */
export function availableRanges(history: HistoryEntry[]): RangeChoice[] {
  const sp = spanOf(history)
  if (!sp) return []
  const days = Math.ceil((sp.last - sp.first) / DAY)
  return [...(days > 7 ? (['7'] as const) : []), ...(days > 14 ? (['14'] as const) : []), 'all']
}

/** Keeps the last N days counted back from the newest point. */
export function filterRange(history: HistoryEntry[], choice: RangeChoice): HistoryEntry[] {
  const sp = spanOf(history)
  if (!sp || choice === 'all') return history
  const cutoff = sp.last - Number(choice) * DAY
  return history.filter((h) => Date.parse(h.t) > cutoff)
}

const TICK_STEPS_DAYS = [1, 2, 3, 7, 14, 28]
const TICK_WIDTH = 64 // px per "24. 11." label including breathing room

/** Evenly spaced tick timestamps, one per N days, with N chosen so labels cannot overlap at this width. */
export function timeTicks(first: number, last: number, width: number): number[] {
  if (!(last > first)) return [first]
  const maxTicks = Math.max(2, Math.floor((width > 0 ? width : 320) / TICK_WIDTH))
  const span = last - first
  const step = TICK_STEPS_DAYS.find((d) => Math.floor(span / (d * DAY)) + 1 <= maxTicks) ?? 56
  const ticks: number[] = []
  for (let t = first; t <= last; t += step * DAY) ticks.push(t)
  return ticks
}
