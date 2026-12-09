import { describe, expect, it } from 'vitest'
import { aggregate, cityHourly, expectedAt, hourlySeries, rankEmpty, summarize } from './stats'
import { city, profile, station, stations } from '@/test-fixtures'

describe('rankEmpty', () => {
  it('excludes null emptyRate and samples < 100, sorts descending', () => {
    expect(rankEmpty(stations).map((s) => s.id)).toEqual([1, 2, 3])
  })
  it('breaks ties by samples then name', () => {
    expect(rankEmpty(stations).slice(1).map((s) => s.id)).toEqual([2, 3]) // 0.25 each: more samples first
    const tie = [station({ id: 8, name: 'B', emptyRate: 0.5, samples: 200 }), station({ id: 9, name: 'A', emptyRate: 0.5, samples: 200 })]
    expect(rankEmpty(tie).map((s) => s.name)).toEqual(['A', 'B'])
  })
  it('keeps exactly 100 samples and drops 99', () => {
    const r = rankEmpty([station({ id: 1, name: 'a', samples: 100 }), station({ id: 2, name: 'b', samples: 99 })])
    expect(r.map((s) => s.id)).toEqual([1])
  })
  it('keeps a legitimate 0 rate', () => {
    expect(rankEmpty([station({ id: 1, name: 'a', emptyRate: 0, samples: 300 })])).toHaveLength(1)
  })
  it('handles an empty list and does not mutate input', () => {
    expect(rankEmpty([])).toEqual([])
    const copy = [...stations]
    rankEmpty(stations)
    expect(stations).toEqual(copy)
  })
})

describe('summarize', () => {
  it('counts active / empty / maintenance', () => {
    expect(summarize(stations)).toEqual({ active: 3, empty: 1, maintenance: 1 })
    const s = summarize(stations)
    expect(s.active + s.empty + s.maintenance).toBe(stations.length) // partition
    expect(summarize([])).toEqual({ active: 0, empty: 0, maintenance: 0 })
  })
})

describe('aggregate', () => {
  it('weights by n instead of averaging the averages', () => {
    const a = aggregate([
      { dow: 0, hour: 8, avgBikes: 10, emptyRate: 0, n: 90 },
      { dow: 1, hour: 8, avgBikes: 0, emptyRate: 1, n: 10 },
    ])
    expect(a.avgBikes).toBeCloseTo(9)
    expect(a.emptyRate).toBeCloseTo(0.1)
    expect(a.n).toBe(100)
  })
  it('ignores n = 0 entries even when they carry values', () => {
    const a = aggregate([
      { dow: 0, hour: 8, avgBikes: 6, emptyRate: 0.2, n: 5 },
      { dow: 1, hour: 8, avgBikes: 999, emptyRate: 1, n: 0 },
    ])
    expect(a.avgBikes).toBe(6)
    expect(a.emptyRate).toBe(0.2)
  })
  it('returns null for all-null or empty input', () => {
    expect(aggregate([{ dow: 0, hour: 0, avgBikes: null, emptyRate: null, n: 0 }])).toEqual({ avgBikes: null, emptyRate: null, n: 0 })
    expect(aggregate([])).toEqual({ avgBikes: null, emptyRate: null, n: 0 })
  })
})

describe('hourlySeries / expectedAt', () => {
  const p = profile((dow, hour) => (hour === 8 ? { avgBikes: dow === 0 ? 10 : 0, n: dow === 0 ? 90 : 10 } : {}))
  it('returns 24 hours; whole week is sample-weighted', () => {
    const s = hourlySeries(p, null)
    expect(s).toHaveLength(24)
    expect(s[8]?.avgBikes).toBeCloseTo((10 * 90) / (90 + 60)) // six other days, n = 10 each
  })
  it('selects a single weekday', () => {
    expect(hourlySeries(p, 0)[8]?.avgBikes).toBe(10)
    expect(hourlySeries(p, 3)[8]?.avgBikes).toBe(0)
  })
  it('yields nulls for an hour without samples', () => {
    const empty = profile(() => ({ avgBikes: null, emptyRate: null, n: 0 }))
    expect(hourlySeries(empty, null).every((h) => h.avgBikes === null)).toBe(true)
  })
  it('expectedAt covers an inclusive hour range and wraps over midnight', () => {
    const q = profile((_d, hour) => ({ avgBikes: hour, n: 1 }))
    expect(expectedAt(q, 0, 8, 10).avgBikes).toBe(9)
    expect(expectedAt(q, 0, 23, 1).n).toBe(3)
    expect(expectedAt(q, 0, 5, 5).avgBikes).toBe(5)
  })
})

describe('expectedAt across midnight', () => {
  // value = dow * 100 + hour, so every selected cell is identifiable from the mean
  const q = profile((dow, hour) => ({ avgBikes: dow * 100 + hour, n: 1 }))
  it('Mon 22:00 -> 02:00 is Mon 22-23 plus Tue 00-02', () => {
    const a = expectedAt(q, 0, 22, 2)
    expect(a.n).toBe(5)
    expect(a.avgBikes).toBeCloseTo((22 + 23 + 100 + 101 + 102) / 5)
  })
  it('Sunday wraps to Monday', () => {
    const a = expectedAt(q, 6, 23, 1)
    expect(a.n).toBe(3)
    expect(a.avgBikes).toBeCloseTo((623 + 0 + 1) / 3)
  })
  it('from == to is that single hour only', () => {
    expect(expectedAt(q, 2, 5, 5)).toMatchObject({ n: 1, avgBikes: 205 })
  })
  it('full day 0..23 is the whole weekday, and 0 -> 23 does not wrap', () => {
    expect(expectedAt(q, 3, 0, 23).n).toBe(24)
  })
  it('23 -> 22 wraps to cover 23h on the day plus 23h on the next', () => {
    expect(expectedAt(q, 0, 23, 22).n).toBe(1 + 23)
  })
})

describe('cityHourly', () => {
  it('weights by n over the week and selects a weekday', () => {
    const c = city((dow, h) => (h === 8 ? { emptyShare: dow === 0 ? 0.5 : 0.1, n: dow === 0 ? 100 : 300 } : {}))
    expect(cityHourly(c.profile, null)[8]?.emptyShare).toBeCloseTo((0.5 * 100 + 0.1 * 1800) / 1900)
    expect(cityHourly(c.profile, 0)[8]?.emptyShare).toBe(0.5)
    expect(cityHourly(c.profile, 0)).toHaveLength(24)
  })
  it('ignores n = 0 rows and returns null for no data', () => {
    const c = city((_d, h) => (h === 3 ? { emptyShare: null, avgBikes: null, n: 0 } : {}))
    expect(cityHourly(c.profile, null)[3]).toMatchObject({ emptyShare: null, avgBikes: null, n: 0 })
    expect(cityHourly([], null)[0]?.emptyShare).toBeNull()
  })
})
