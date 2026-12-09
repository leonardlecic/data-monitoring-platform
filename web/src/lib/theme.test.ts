import { describe, expect, it, vi } from 'vitest'
import { applyTheme, loadTheme, parseTheme, resolveTheme, saveTheme, THEME_KEY } from './theme'

describe('theme', () => {
  it('resolves system by the OS preference and explicit choices as-is', () => {
    expect(resolveTheme('system', true)).toBe('dark')
    expect(resolveTheme('system', false)).toBe('light')
    expect(resolveTheme('light', true)).toBe('light')
    expect(resolveTheme('dark', false)).toBe('dark')
  })
  it('parses stored values and falls back to system for invalid ones', () => {
    expect(parseTheme('dark')).toBe('dark')
    expect(parseTheme('purple')).toBe('system')
    expect(parseTheme(null)).toBe('system')
    expect(parseTheme(1)).toBe('system')
  })
  it('persists and reloads', () => {
    saveTheme('dark')
    expect(localStorage.getItem(THEME_KEY)).toBe('dark')
    expect(loadTheme()).toBe('dark')
    localStorage.setItem(THEME_KEY, 'garbage')
    expect(loadTheme()).toBe('system')
  })
  it('survives throwing storage', () => {
    expect(loadTheme({ getItem: () => { throw new Error('x') } })).toBe('system')
    expect(() => saveTheme('light', { setItem: () => { throw new Error('x') } })).not.toThrow()
  })
  it('applies the dark class and color-scheme', () => {
    applyTheme('dark')
    expect(document.documentElement).toHaveClass('dark')
    expect(document.documentElement.style.colorScheme).toBe('dark')
    applyTheme('light')
    expect(document.documentElement).not.toHaveClass('dark')
  })
})

describe('theme with blocked storage', () => {
  it('does not throw when reading window.localStorage itself throws (SecurityError)', () => {
    const spy = vi.spyOn(window, 'localStorage', 'get').mockImplementation(() => {
      throw new DOMException('denied', 'SecurityError')
    })
    expect(loadTheme()).toBe('system')
    expect(() => saveTheme('dark')).not.toThrow()
    spy.mockRestore()
  })
})
