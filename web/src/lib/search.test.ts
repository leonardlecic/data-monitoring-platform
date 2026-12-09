import { describe, expect, it } from 'vitest'
import { filterByName, normalize } from './search'
import { stations } from '@/test-fixtures'

describe('search', () => {
  it('normalizes case and diacritics', () => {
    expect(normalize('ŠPANSKO')).toBe('spansko')
    expect(normalize('Đakovačka')).toBe('dakovacka')
    expect(normalize('  Čićarija ')).toBe('cicarija')
  })
  it("finds 'ŠPANSKO' with 'spansko' and the reverse", () => {
    expect(filterByName(stations, 'spansko').map((s) => s.id)).toEqual([1])
    expect(filterByName([{ name: 'spansko' }], 'ŠPAN')).toHaveLength(1)
  })
  it('matches every token in any order', () => {
    expect(filterByName(stations, 'jelacica trg').map((s) => s.id)).toEqual([2])
  })
  it('returns everything for an empty or blank query and nothing for no match', () => {
    expect(filterByName(stations, '')).toHaveLength(stations.length)
    expect(filterByName(stations, '   ')).toHaveLength(stations.length)
    expect(filterByName(stations, 'zzz')).toEqual([])
  })
  it('does not treat regex characters specially', () => {
    expect(filterByName(stations, '.*')).toEqual([])
  })
})
