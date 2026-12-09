import { describe, expect, it, vi } from 'vitest'
import { createFavoritesStore, FAVORITES_KEY, parseFavorites } from './favorites'

const memory = (initial?: string) => {
  const m = new Map<string, string>(initial ? [[FAVORITES_KEY, initial]] : [])
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), m }
}

describe('favorites store', () => {
  it('adds, removes and persists', () => {
    const mem = memory()
    const s = createFavoritesStore(mem)
    s.toggle(1)
    s.toggle(2)
    expect(s.getState().ids).toEqual([1, 2])
    s.toggle(1)
    expect(s.getState().ids).toEqual([2])
    expect(JSON.parse(mem.m.get(FAVORITES_KEY)!).ids).toEqual([2])
    expect(createFavoritesStore(mem).getState().ids).toEqual([2])
  })
  it('never stores a duplicate (toggle twice = removed)', () => {
    const s = createFavoritesStore(memory())
    s.toggle(7)
    s.toggle(7)
    expect(s.getState().ids).toEqual([])
    expect(parseFavorites('{"ids":[3,3,3]}').ids).toEqual([3])
  })
  it.each(['{bad', 'null', '42', '"x"', '{"ids":"nope"}', ''])('survives corrupt storage %j', (raw) => {
    expect(createFavoritesStore(memory(raw)).getState()).toEqual({ ids: [], usual: {} })
  })
  it('drops invalid ids and usual-time entries', () => {
    const st = parseFavorites('{"ids":[1,"2",1.5,3],"usual":{"1":{"dow":9,"from":8,"to":9},"3":{"dow":2,"from":7,"to":9},"99":{"dow":0,"from":1,"to":2}}}')
    expect(st.ids).toEqual([1, 3])
    expect(st.usual).toEqual({ '3': { dow: 2, from: 7, to: 9 } })
  })
  it('keeps usual time only for favourites and removes it with the favourite', () => {
    const s = createFavoritesStore(memory())
    s.setUsual(1, { dow: 0, from: 8, to: 9 })
    expect(s.getState().usual).toEqual({})
    s.toggle(1)
    s.setUsual(1, { dow: 0, from: 8, to: 9 })
    expect(s.getState().usual['1']).toBeDefined()
    s.toggle(1)
    expect(s.getState().usual).toEqual({})
  })
  it('clear empties everything and notifies subscribers', () => {
    const s = createFavoritesStore(memory())
    const l = vi.fn()
    s.subscribe(l)
    s.toggle(1)
    s.clear()
    expect(s.getState().ids).toEqual([])
    expect(l).toHaveBeenCalledTimes(2)
  })
  it('keeps working when storage throws', () => {
    const s = createFavoritesStore({ getItem: () => { throw new Error('x') }, setItem: () => { throw new Error('x') } })
    s.toggle(1)
    expect(s.getState().ids).toEqual([1])
  })
  it('works without storage', () => {
    const s = createFavoritesStore(null)
    s.toggle(1)
    expect(s.has(1)).toBe(true)
  })
})
