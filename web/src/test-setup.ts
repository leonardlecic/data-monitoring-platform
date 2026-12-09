import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach } from 'vitest'
import { mockMatchMedia } from './test-utils'

afterEach(() => {
  cleanup()
  localStorage.clear()
  window.location.hash = ''
  mockMatchMedia()
})

mockMatchMedia()

if (!('ResizeObserver' in globalThis)) {
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
}
