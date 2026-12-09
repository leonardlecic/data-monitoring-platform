import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, renderHook } from '@testing-library/react'
import { LIVE_INTERVAL_MS, LIVE_TIMEOUT_MS, nextDelay, useLive } from './use-live'

const feedBody = JSON.stringify({ countries: [{ cities: [{ uid: 1172, places: [{ uid: 1, spot: true, bikes_available_to_rent: 2, free_racks: 3, maintenance: false }] }] }] })
const okResponse = () => Promise.resolve(new Response(feedBody))

let visibility: DocumentVisibilityState = 'visible'
const setVisibility = (v: DocumentVisibilityState) => {
  visibility = v
  document.dispatchEvent(new Event('visibilitychange'))
}

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date('2026-12-09T10:00:00Z'))
  visibility = 'visible'
  vi.spyOn(document, 'visibilityState', 'get').mockImplementation(() => visibility)
})
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

const flush = () => act(async () => { await vi.advanceTimersByTimeAsync(0) })
const advance = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms) })

describe('nextDelay', () => {
  it('is 60 s, then doubles per failure up to 5 minutes', () => {
    expect([0, 1, 2, 3, 4, 5, 9].map(nextDelay)).toEqual([60_000, 60_000, 120_000, 240_000, 300_000, 300_000, 300_000])
  })
})

describe('useLive', () => {
  it('fetches on load (pending until it answers), then ok with a fetch time', async () => {
    const f = vi.fn(okResponse)
    const { result } = renderHook(() => useLive(f as never))
    expect(result.current.status).toBe('pending')
    await flush()
    expect(result.current.status).toBe('ok')
    expect(result.current.snapshot?.readings.get(1)?.bikes).toBe(2)
    expect(result.current.snapshot?.fetchedAt).toBe('2026-12-09T10:00:00.000Z')
  })

  it('polls every 60 s', async () => {
    const f = vi.fn(okResponse)
    renderHook(() => useLive(f as never))
    await flush()
    expect(f).toHaveBeenCalledTimes(1)
    await advance(LIVE_INTERVAL_MS - 1)
    expect(f).toHaveBeenCalledTimes(1)
    await advance(1)
    expect(f).toHaveBeenCalledTimes(2)
    await advance(LIVE_INTERVAL_MS)
    expect(f).toHaveBeenCalledTimes(3)
  })

  it('pauses while the tab is hidden and refreshes on return when older than 60 s', async () => {
    const f = vi.fn(okResponse)
    renderHook(() => useLive(f as never))
    await flush()
    act(() => setVisibility('hidden'))
    await advance(10 * LIVE_INTERVAL_MS)
    expect(f).toHaveBeenCalledTimes(1) // nothing while hidden
    act(() => setVisibility('visible'))
    await flush()
    expect(f).toHaveBeenCalledTimes(2) // data older than 60 s: refetch at once
  })

  it('does not refetch on return when the data is fresher than 60 s', async () => {
    const f = vi.fn(okResponse)
    renderHook(() => useLive(f as never))
    await flush()
    await advance(20_000)
    act(() => setVisibility('hidden'))
    act(() => setVisibility('visible'))
    await flush()
    expect(f).toHaveBeenCalledTimes(1)
    await advance(40_000) // the regular poll resumes 60 s after the last answer
    expect(f).toHaveBeenCalledTimes(2)
  })

  it('does not start while the page is hidden, and starts when it becomes visible', async () => {
    visibility = 'hidden'
    const f = vi.fn(okResponse)
    renderHook(() => useLive(f as never))
    await flush()
    expect(f).not.toHaveBeenCalled()
    act(() => setVisibility('visible'))
    await flush()
    expect(f).toHaveBeenCalledTimes(1)
  })

  it('aborts a hanging request after 8 s and reports unavailable', async () => {
    let signal!: AbortSignal
    const f = vi.fn((_u: string, init: RequestInit) => {
      signal = init.signal!
      return new Promise<Response>((_res, rej) => signal.addEventListener('abort', () => rej(new DOMException('aborted', 'AbortError'))))
    })
    const { result } = renderHook(() => useLive(f as never))
    await flush()
    expect(result.current.status).toBe('pending')
    await advance(LIVE_TIMEOUT_MS)
    expect(signal.aborted).toBe(true)
    expect(result.current.status).toBe('unavailable')
  })

  it('never has two requests in flight', async () => {
    let calls = 0
    const f = vi.fn(() => { calls++; return new Promise<Response>(() => {}) }) // never answers
    renderHook(() => useLive(f as never))
    await flush()
    act(() => { setVisibility('hidden'); setVisibility('visible') })
    await advance(5000)
    expect(calls).toBe(1)
  })

  it('backs off exponentially after failures and recovers on success', async () => {
    let fail = true
    const f = vi.fn(() => (fail ? Promise.reject(new TypeError('offline')) : okResponse()))
    const { result } = renderHook(() => useLive(f as never))
    await flush()
    expect(result.current.status).toBe('unavailable')
    expect(result.current.snapshot).toBeNull()
    await advance(60_000) // failure 1 -> 60 s
    expect(f).toHaveBeenCalledTimes(2)
    await advance(119_999) // failure 2 -> 120 s
    expect(f).toHaveBeenCalledTimes(2)
    await advance(1)
    expect(f).toHaveBeenCalledTimes(3)
    fail = false
    await advance(240_000) // failure 3 -> 240 s
    expect(f).toHaveBeenCalledTimes(4)
    expect(result.current.status).toBe('ok')
    await advance(LIVE_INTERVAL_MS) // back to the normal interval
    expect(f).toHaveBeenCalledTimes(5)
  })

  it('garbage and HTTP errors count as unavailable and never throw', async () => {
    const f = vi.fn(() => Promise.resolve(new Response('<html>nope', { status: 200 })))
    const { result } = renderHook(() => useLive(f as never))
    await flush()
    expect(result.current.status).toBe('unavailable')
  })

  it('aborts the request and stops polling on unmount', async () => {
    let signal!: AbortSignal
    const f = vi.fn((_u: string, init: RequestInit) => { signal = init.signal!; return new Promise<Response>(() => {}) })
    const { unmount } = renderHook(() => useLive(f as never))
    await flush()
    unmount()
    expect(signal.aborted).toBe(true)
    await advance(10 * LIVE_INTERVAL_MS)
    expect(f).toHaveBeenCalledTimes(1)
  })
})
