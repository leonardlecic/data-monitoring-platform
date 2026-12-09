import { describe, expect, it } from 'vitest'
import { fillGaps, historyTitle } from './history'

const h = (t: string, bikes: number | null = 3) => ({ t, bikes, empty: 0, n: 5 })

describe('fillGaps', () => {
  it('inserts a null point after a multi-hour gap so the line breaks', () => {
    const out = fillGaps([h('2026-12-07T10:00:00+01:00'), h('2026-12-07T11:00:00+01:00'), h('2026-12-07T15:00:00+01:00')])
    expect(out).toHaveLength(4)
    expect(out[2]).toMatchObject({ bikes: null, empty: null })
    expect(out[2]!.ts).toBe(Date.parse('2026-12-07T12:00:00+01:00'))
  })
  it('leaves consecutive hours alone, including across the DST offset change', () => {
    const out = fillGaps([h('2026-10-25T02:00:00+02:00'), h('2026-10-25T02:00:00+01:00'), h('2026-10-25T03:00:00+01:00')])
    expect(out.every((p) => p.bikes !== null)).toBe(true)
    expect(out).toHaveLength(3)
  })
  it('sorts unsorted input and handles empty / single', () => {
    expect(fillGaps([h('2026-12-07T11:00:00+01:00'), h('2026-12-07T10:00:00+01:00')]).map((p) => p.ts)).toEqual([
      Date.parse('2026-12-07T10:00:00+01:00'), Date.parse('2026-12-07T11:00:00+01:00'),
    ])
    expect(fillGaps([])).toEqual([])
    expect(fillGaps([h('2026-12-07T11:00:00+01:00')])).toHaveLength(1)
  })
})

describe('historyTitle', () => {
  it('is derived from the real span', () => {
    expect(historyTitle([h('2026-11-24T00:00:00+01:00'), h('2026-12-07T23:00:00+01:00')])).toBe('Zadnjih 14 dana')
    expect(historyTitle([h('2026-12-01T00:00:00+01:00'), h('2026-12-04T05:00:00+01:00')])).toBe('Zadnjih 4 dana')
  })
  it('handles one point and no history', () => {
    expect(historyTitle([h('2026-12-01T00:00:00+01:00')])).toBe('Zadnji dan')
    expect(historyTitle([])).toBe('Povijest dostupnosti')
  })
})

import { availableRanges, filterRange, timeTicks } from './history'

const DAY = 86_400_000
const T0 = Date.parse('2026-11-06T00:00:00+01:00')
const series = (hours: number) =>
  Array.from({ length: hours }, (_, i) => h(new Date(T0 + i * 3_600_000).toISOString(), i % 7))
const period = { from: '2026-11-06T00:00:00+01:00', to: '2026-12-08T00:00:00+01:00' } // 32 days

describe('historyTitle with the data period', () => {
  it('says "Cijelo razdoblje (N dana)" when the history covers >= 90% of the period', () => {
    expect(historyTitle(series(32 * 24), period)).toBe('Cijelo razdoblje (32 dana)')
    expect(historyTitle(series(29 * 24), period)).toBe('Cijelo razdoblje (29 dana)') // 28.96 d vs 28.8 d needed
  })
  it('says "Zadnjih N dana" below 90% and without a period', () => {
    expect(historyTitle(series(14 * 24), period)).toBe('Zadnjih 14 dana')
    expect(historyTitle(series(32 * 24))).toBe('Zadnjih 32 dana')
  })
  it('keeps the short and empty cases', () => {
    expect(historyTitle([], period)).toBe('Povijest dostupnosti')
    expect(historyTitle(series(1), period)).toBe('Zadnji dan')
  })
})

describe('range filtering', () => {
  const long = series(32 * 24) // 768 points
  it('offers 7 / 14 / all only when the history is longer than the range', () => {
    expect(availableRanges(long)).toEqual(['7', '14', 'all'])
    expect(availableRanges(series(10 * 24))).toEqual(['7', 'all'])
    expect(availableRanges(series(5 * 24))).toEqual(['all'])
    expect(availableRanges([])).toEqual([])
  })
  it('keeps the last 7 / 14 days counted from the newest point, or everything', () => {
    expect(filterRange(long, '7')).toHaveLength(7 * 24)
    expect(filterRange(long, '14')).toHaveLength(14 * 24)
    expect(filterRange(long, 'all')).toBe(long)
    expect(filterRange(long, '7').at(-1)).toBe(long.at(-1))
  })
  it('does not break on a history shorter than the range or an empty one', () => {
    const short = series(48)
    expect(filterRange(short, '7')).toHaveLength(48)
    expect(filterRange([], '14')).toEqual([])
  })
  it('fillGaps keeps its gap breaks on a long series', () => {
    const gappy = [...series(100), ...series(100).map((p) => ({ ...p, t: new Date(Date.parse(p.t) + 300 * 3_600_000).toISOString() }))]
    const out = fillGaps(gappy)
    expect(out).toHaveLength(201)
    expect(out.filter((p) => p.bikes === null)).toHaveLength(1)
  })
})

describe('timeTicks', () => {
  const first = T0
  const last = T0 + 32 * DAY
  it('uses roughly weekly ticks at phone width and never exceeds width/64 ticks', () => {
    const t = timeTicks(first, last, 320)
    expect(t.length).toBeLessThanOrEqual(5)
    expect(t[1]! - t[0]!).toBeGreaterThanOrEqual(7 * DAY)
  })
  it('is denser on wide charts and has no overlap at any width', () => {
    expect(timeTicks(first, last, 800).length).toBeGreaterThan(timeTicks(first, last, 320).length)
    for (const w of [200, 320, 380, 800]) {
      const t = timeTicks(first, last, w)
      expect(t.length).toBeLessThanOrEqual(Math.max(2, Math.floor(w / 64)))
    }
  })
  it('handles one point, zero width and a short span', () => {
    expect(timeTicks(first, first, 320)).toEqual([first])
    expect(timeTicks(first, last, 0).length).toBeGreaterThan(1)
    expect(timeTicks(first, first + 3 * DAY, 320)).toHaveLength(4)
  })
})
