import { describe, expect, it } from 'vitest'
import { DASH, fmtDate, fmtDateTime, fmtHour, fmtFreeSpaces, fmtNumber, fmtPercent, freeSpacesLabel } from './format'

const nbsp = (s: string) => s.replace(/\s/g, ' ')

describe('format', () => {
  it('uses Croatian decimal comma and grouping', () => {
    expect(fmtNumber(4.25)).toBe('4,3')
    expect(fmtNumber(7401, 0)).toBe('7.401')
    expect(fmtNumber(1234567, 0)).toBe('1.234.567')
    expect(fmtNumber(3, 1)).toBe('3')
  })
  it('formats ratios as percent', () => {
    expect(nbsp(fmtPercent(0.2256, 1))).toBe('22,6 %')
    expect(nbsp(fmtPercent(0))).toBe('0 %')
    expect(nbsp(fmtPercent(1))).toBe('100 %')
  })
  it('renders null, undefined and NaN as an en dash', () => {
    expect(fmtNumber(null)).toBe(DASH)
    expect(fmtNumber(undefined)).toBe(DASH)
    expect(fmtNumber(NaN)).toBe(DASH)
    expect(fmtPercent(null)).toBe(DASH)
    expect(fmtDateTime(null)).toBe(DASH)
    expect(fmtDateTime('garbage')).toBe(DASH)
  })
  it('converts UTC to Europe/Zagreb including DST', () => {
    expect(nbsp(fmtDateTime('2026-12-08T15:07:02+00:00'))).toContain('16:07') // CET, +1
    expect(nbsp(fmtDateTime('2026-07-08T15:07:02+00:00'))).toContain('17:07') // CEST, +2
  })
  it('rolls the date over at local midnight', () => {
    expect(fmtDate('2026-12-08T23:30:00+00:00')).toMatch(/^0?9\. ?12\. ?2026/)
  })
  it('pads hours', () => expect(fmtHour(7)).toBe('07:00'))
})

import { afterEach } from 'vitest'
import { setTimezone } from './format'

describe('format additions', () => {
  afterEach(() => setTimezone(undefined))

  it('fixed digits keep one decimal for whole numbers (KPI tile)', () => {
    expect(fmtNumber(3, 1, true)).toBe('3,0')
    expect(fmtNumber(3.46, 1, true)).toBe('3,5')
    expect(fmtNumber(null, 1, true)).toBe(DASH)
  })
  it('uses meta.timezone when valid and falls back to Europe/Zagreb when not', () => {
    expect(setTimezone('America/New_York')).toBe('America/New_York')
    expect(nbsp(fmtDateTime('2026-12-08T15:07:02+00:00'))).toContain('10:07')
    expect(setTimezone('Not/AZone')).toBe('Europe/Zagreb')
    expect(nbsp(fmtDateTime('2026-12-08T15:07:02+00:00'))).toContain('16:07')
    expect(setTimezone('')).toBe('Europe/Zagreb')
  })
})

describe('free spaces (Croatian plural)', () => {
  it.each([
    [0, 'slobodnih mjesta'], [1, 'slobodno mjesto'], [2, 'slobodna mjesta'], [4, 'slobodna mjesta'], [5, 'slobodnih mjesta'],
    [11, 'slobodnih mjesta'], [12, 'slobodnih mjesta'], [14, 'slobodnih mjesta'], [20, 'slobodnih mjesta'],
    [21, 'slobodno mjesto'], [22, 'slobodna mjesta'], [25, 'slobodnih mjesta'], [101, 'slobodno mjesto'], [111, 'slobodnih mjesta'],
  ])('%i -> %s', (n, label) => expect(freeSpacesLabel(n)).toBe(label))
  it('formats the count with the noun and omits a missing value', () => {
    expect(fmtFreeSpaces(22)).toBe('22 slobodna mjesta')
    expect(fmtFreeSpaces(0)).toBe('0 slobodnih mjesta')
    expect(fmtFreeSpaces(1)).toBe('1 slobodno mjesto')
    expect(fmtFreeSpaces(null)).toBeNull()
  })
})
