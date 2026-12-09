import { useEffect, useState } from 'react'
import { fetchLive, type LiveSnapshot } from '@/lib/live'

export const LIVE_INTERVAL_MS = 60_000
export const LIVE_TIMEOUT_MS = 8_000
export const LIVE_MAX_BACKOFF_MS = 5 * 60_000

export type LiveState =
  | { status: 'pending'; snapshot: null } // nothing answered yet: show the collected snapshot
  | { status: 'ok'; snapshot: LiveSnapshot }
  | { status: 'unavailable'; snapshot: null } // last attempt failed: collected snapshot, labelled as such

/** What the UI needs to label the data. */
export interface LiveInfo {
  status: LiveState['status']
  fetchedAt: string | null
}
export const liveInfo = (s: LiveState): LiveInfo => ({ status: s.status, fetchedAt: s.snapshot?.fetchedAt ?? null })

const PENDING: LiveState = { status: 'pending', snapshot: null }

/** Delay before the next attempt: 60 s normally, doubling after each failure up to 5 min. */
export const nextDelay = (failures: number): number =>
  failures <= 0 ? LIVE_INTERVAL_MS : Math.min(LIVE_MAX_BACKOFF_MS, LIVE_INTERVAL_MS * 2 ** (failures - 1))

/**
 * Polls the live feed while the tab is visible: once on load, then every 60 s; paused while hidden and
 * refreshed on return when older than 60 s. One request at a time, 8 s timeout, never throws into the UI.
 */
export function useLive(fetchImpl: typeof fetch = fetch): LiveState {
  const [state, setState] = useState<LiveState>(PENDING)

  useEffect(() => {
    let stopped = false
    let timer: ReturnType<typeof setTimeout> | undefined
    let controller: AbortController | null = null
    let failures = 0
    let lastOk = -Infinity

    const visible = () => document.visibilityState === 'visible'
    const schedule = () => {
      clearTimeout(timer)
      if (!stopped && visible()) timer = setTimeout(() => void tick(), nextDelay(failures))
    }

    async function tick() {
      clearTimeout(timer)
      if (stopped || controller || !visible()) return // one request at a time; paused while hidden
      const ctrl = (controller = new AbortController())
      const timeout = setTimeout(() => ctrl.abort(), LIVE_TIMEOUT_MS)
      try {
        const readings = await fetchLive(ctrl.signal, fetchImpl)
        if (stopped) return
        failures = 0
        lastOk = Date.now()
        setState({ status: 'ok', snapshot: { readings, fetchedAt: new Date().toISOString() } })
      } catch {
        if (stopped) return
        failures++
        setState({ status: 'unavailable', snapshot: null })
      } finally {
        clearTimeout(timeout)
        controller = null
        schedule()
      }
    }

    const onVisibility = () => {
      if (!visible()) {
        clearTimeout(timer) // paused; an in-flight request just finishes (and cannot reschedule while hidden)
      } else if (Date.now() - lastOk >= LIVE_INTERVAL_MS) {
        void tick()
      } else {
        // fresh enough: just resume the rhythm, 60 s after the last answer
        clearTimeout(timer)
        timer = setTimeout(() => void tick(), LIVE_INTERVAL_MS - (Date.now() - lastOk))
      }
    }

    document.addEventListener('visibilitychange', onVisibility)
    void tick()
    return () => {
      stopped = true
      clearTimeout(timer)
      controller?.abort()
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [fetchImpl])

  return state
}
