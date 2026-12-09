import { describe, expect, it } from 'vitest'
import { formatHash, parseHash } from './route'

describe('route', () => {
  it('parses views and stations', () => {
    expect(parseHash('#/view/karta')).toEqual({ kind: 'view', view: 'karta' })
    expect(parseHash('#/station/556632908')).toEqual({ kind: 'station', id: 556632908 })
  })
  it('falls back to the default view for unknown or malformed hashes', () => {
    const def = { kind: 'view', view: 'pregled' }
    expect(parseHash('')).toEqual(def)
    expect(parseHash('#')).toEqual(def)
    expect(parseHash('#/view/nepoznato')).toEqual(def)
    expect(parseHash('#/view/')).toEqual(def)
    expect(parseHash('#/station/abc')).toEqual(def)
    expect(parseHash('#/station/12abc')).toEqual(def)
    expect(parseHash('#/station/-5')).toEqual(def)
    expect(parseHash('#/station/')).toEqual(def)
    expect(parseHash('#/x/1')).toEqual(def)
  })
  it('round-trips', () => {
    for (const r of [{ kind: 'view', view: 'favoriti' }, { kind: 'station', id: 42 }] as const) {
      expect(parseHash(formatHash(r))).toEqual(r)
    }
    expect(formatHash({ kind: 'station', id: 7 })).toBe('#/station/7')
  })
})
