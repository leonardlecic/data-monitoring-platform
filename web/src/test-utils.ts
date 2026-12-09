import { vi } from 'vitest'

/** jsdom has no matchMedia. `matches` decides each query; default = desktop width, motion allowed. */
export function mockMatchMedia(matches: (q: string) => boolean = (q) => q.includes('min-width')) {
  window.matchMedia = vi.fn().mockImplementation((query: string) => ({
    matches: matches(query),
    media: query,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    addListener: vi.fn(),
    removeListener: vi.fn(),
    dispatchEvent: vi.fn(),
    onchange: null,
  }))
}

export const mobile = () => mockMatchMedia(() => false)
export const desktop = () => mockMatchMedia()
