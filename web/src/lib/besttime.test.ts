import { describe, expect, it } from 'vitest'
import { bestTimes, bestTimeText, fmtWindow } from './besttime'
import { profile } from '@/test-fixtures'

// hour-shaped profile: bikes peak at 7-9, empties peak at 17-19
const shaped = profile((_d, h) => ({
  avgBikes: h >= 7 && h <= 9 ? 10 : 3,
  emptyRate: h >= 17 && h <= 19 ? 0.6 : 0.05,
  n: 50,
}))

describe('bestTimes', () => {
  it('finds the best and worst three-hour windows', () => {
    const t = bestTimes(shaped, null)
    expect(t.mostBikes?.start).toBe(7)
    expect(t.mostEmpty?.start).toBe(17)
    expect(bestTimeText(t)).toBe('Najviše bicikala: 07–09 h · Najčešće prazno: 17–19 h')
  })
  it('wraps around midnight', () => {
    const p = profile((_d, h) => ({ avgBikes: [22, 23, 0].includes(h) ? 9 : 2, emptyRate: [23, 0, 1].includes(h) ? 0.7 : 0.1, n: 40 }))
    const t = bestTimes(p, null)
    expect(t.mostBikes?.start).toBe(22)
    expect(t.mostEmpty?.start).toBe(23)
    expect(fmtWindow(22)).toBe('22–00 h')
    expect(bestTimeText(t)).toBe('Najviše bicikala: 22–00 h · Najčešće prazno: 23–01 h')
  })
  it('respects the selected weekday', () => {
    const p = profile((dow, h) => ({ avgBikes: dow === 2 ? (h >= 12 && h <= 14 ? 12 : 1) : h >= 7 && h <= 9 ? 12 : 1, emptyRate: 0.1, n: 50 }))
    expect(bestTimes(p, 2).mostBikes?.start).toBe(12)
    expect(bestTimes(p, 0).mostBikes?.start).toBe(7)
  })
  it('ignores buckets with fewer than 20 samples', () => {
    const p = profile((_d, h) => ({ avgBikes: h === 3 ? 50 : 4 + (h === 10 ? 1 : 0), emptyRate: 0.1, n: h === 3 ? 5 : 30 }))
    const t = bestTimes(p, 0) // single weekday: n = 5 at hour 3 is dropped, so no window may include it
    expect(t.mostBikes?.start).toBeGreaterThanOrEqual(8)
    expect(t.mostBikes!.start).toBeLessThanOrEqual(10)
  })
  it('breaks ties by the earliest window', () => {
    const p = profile((_d, h) => ({ avgBikes: h < 3 || (h >= 12 && h < 15) ? 8 : 2, emptyRate: 0.1, n: 40 }))
    expect(bestTimes(p, null).mostBikes?.start).toBe(0)
  })
  it('says nothing when everything is equal, null or without samples', () => {
    expect(bestTimes(profile(), null)).toEqual({ mostBikes: null, mostEmpty: null })
    expect(bestTimeText(bestTimes(profile(() => ({ avgBikes: null, emptyRate: null, n: 0 })), null))).toBeNull()
    expect(bestTimeText(bestTimes(profile(() => ({ n: 3 })), null))).toBeNull()
  })
  it('omits the "empty" half when no window is ever empty', () => {
    const p = profile((_d, h) => ({ avgBikes: h === 8 ? 9 : 2, emptyRate: 0, n: 40 }))
    expect(bestTimeText(bestTimes(p, null))).toMatch(/^Najviše bicikala: .*$/)
    expect(bestTimeText(bestTimes(p, null))).not.toContain('prazno')
  })
  describe('single weekday, window past midnight', () => {
    // bikes/empties peak at 23 h of `peakDay` and at 0-1 h of the day AFTER it; the peak day's own 0-1 h is flat
    const p = (peakDay: number) =>
      profile((d, h) => {
        const hot = (d === peakDay && h === 23) || (d === (peakDay + 1) % 7 && h <= 1)
        return { avgBikes: hot ? 12 : 2, emptyRate: hot ? 0.8 : 0.1, n: 40 }
      })
    it('Monday 23-01 h uses Tuesday 0-1 h, not Monday 0-1 h', () => {
      const t = bestTimes(p(0), 0)
      expect(t.mostBikes).toMatchObject({ start: 23 })
      expect(t.mostBikes!.value).toBeCloseTo(12)
      expect(t.mostEmpty).toMatchObject({ start: 23 })
      expect(t.mostEmpty!.value).toBeCloseTo(0.8)
    })
    it('Sunday wraps to Monday', () => {
      const t = bestTimes(p(6), 6)
      expect(t.mostBikes).toMatchObject({ start: 23 })
      expect(t.mostBikes!.value).toBeCloseTo(12)
    })
    it('does not combine the start of the same day', () => {
      // only Monday 0-1 h is hot: a Monday window at 23 h must NOT see it
      const same = profile((d, h) => ({ avgBikes: d === 0 && h <= 1 ? 12 : 2, emptyRate: 0.1, n: 40 }))
      expect(bestTimes(same, 0).mostBikes?.start).not.toBe(23)
    })
    it('whole week behaviour is unchanged (wraps within the averaged day)', () => {
      const wk = profile((_d, h) => ({ avgBikes: [23, 0, 1].includes(h) ? 9 : 2, emptyRate: 0.1, n: 40 }))
      expect(bestTimes(wk, null).mostBikes).toMatchObject({ start: 23 })
    })
  })
  it('shows nothing when only one window is valid (documented QA L3 choice)', () => {
    const p = profile((_d, h) => ({ avgBikes: 5, emptyRate: 0.2, n: h >= 6 && h <= 8 ? 40 : 3 }))
    expect(bestTimeText(bestTimes(p, 0))).toBeNull()
  })
})
