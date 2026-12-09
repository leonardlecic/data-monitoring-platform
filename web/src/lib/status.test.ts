import { describe, expect, it } from 'vitest'
import { classify } from './status'

const c = (bikes: number, maintenance = false) => classify({ bikes, maintenance })

describe('classify', () => {
  it('0 bikes is empty', () => expect(c(0)).toBe('empty'))
  it('1 and 2 bikes are low', () => {
    expect(c(1)).toBe('low')
    expect(c(2)).toBe('low')
  })
  it('3 or more is good', () => {
    expect(c(3)).toBe('good')
    expect(c(40)).toBe('good')
  })
  it('maintenance wins over the bike count', () => {
    expect(c(0, true)).toBe('maintenance')
    expect(c(9, true)).toBe('maintenance')
  })
  it('does not depend on racks (null racks)', () => {
    expect(classify({ bikes: 2, maintenance: false, racks: null } as never)).toBe('low')
  })
  it('treats a negative count defensively as empty', () => expect(c(-1)).toBe('empty'))
})
