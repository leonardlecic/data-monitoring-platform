import { describe, expect, it, vi } from 'vitest'
import { render, renderHook, screen } from '@testing-library/react'
import { useLastId, useRestoreFocus } from './use-panel-state'
import { useMediaQuery } from './use-media-query'
import { shouldCloseOnEscape } from '@/components/station-panel'

describe('useLastId', () => {
  it('keeps the last station while the id is cleared (closing sheet)', () => {
    const { result, rerender } = renderHook(({ id }) => useLastId(id), { initialProps: { id: null as number | null } })
    expect(result.current).toBeNull()
    rerender({ id: 7 })
    expect(result.current).toBe(7)
    rerender({ id: null })
    expect(result.current).toBe(7)
    rerender({ id: 9 })
    expect(result.current).toBe(9)
  })
})

describe('useRestoreFocus', () => {
  function Harness({ open }: { open: boolean }) {
    useRestoreFocus(open)
    return <button>opener</button>
  }
  it('returns focus to the opener when the panel closes', () => {
    const { rerender } = render(<Harness open={false} />)
    const opener = screen.getByRole('button')
    opener.focus()
    rerender(<Harness open />)
    opener.blur()
    rerender(<Harness open={false} />)
    expect(opener).toHaveFocus()
  })
})

describe('useMediaQuery', () => {
  it('subscribes once, not on every render', () => {
    const add = vi.fn()
    window.matchMedia = vi.fn().mockImplementation(() => ({ matches: true, addEventListener: add, removeEventListener: vi.fn() }))
    const { rerender } = renderHook(() => useMediaQuery('(min-width: 1024px)'))
    rerender()
    rerender()
    expect(add).toHaveBeenCalledTimes(1)
  })
})

describe('shouldCloseOnEscape', () => {
  const ev = (target: Element | null, init: KeyboardEventInit = {}) => {
    const e = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true, ...init })
    Object.defineProperty(e, 'target', { value: target })
    return e
  }
  it('closes for a plain Escape', () => expect(shouldCloseOnEscape(ev(document.body))).toBe(true))
  it('ignores other keys, defaultPrevented, inputs, selects and listboxes', () => {
    expect(shouldCloseOnEscape(ev(document.body, { key: 'a' }))).toBe(false)
    const e = ev(document.body)
    e.preventDefault()
    expect(shouldCloseOnEscape(e)).toBe(false)
    for (const tag of ['input', 'select', 'textarea']) {
      expect(shouldCloseOnEscape(ev(document.createElement(tag)))).toBe(false)
    }
    const lb = document.createElement('div')
    lb.setAttribute('role', 'listbox')
    const opt = document.createElement('div')
    lb.appendChild(opt)
    expect(shouldCloseOnEscape(ev(opt))).toBe(false)
  })
})
