import { useCallback, useEffect, useState } from 'react'
import { setTimezone } from '@/lib/format'
import {
  fetchCity, fetchMeta, fetchStationDetail, fetchStations,
  type CityProfile, type Meta, type Station, type StationDetail,
} from '@/lib/data'

export type Loadable<T> =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; data: T }

const messageOf = (e: unknown) => (e instanceof Error ? e.message : 'Neočekivana pogreška.')

function useLoadable<T>(load: () => Promise<T>, key: unknown): [Loadable<T>, () => void] {
  const [attempt, setAttempt] = useState(0)
  const token = `${String(key)}#${attempt}`
  const [result, setResult] = useState<{ token: string; value: Loadable<T> } | null>(null)

  useEffect(() => {
    let cancelled = false
    load().then(
      (data) => !cancelled && setResult({ token, value: { status: 'ready', data } }),
      (e: unknown) => !cancelled && setResult({ token, value: { status: 'error', message: messageOf(e) } }),
    )
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `load` is stable per `key`
  }, [token])

  // A result from an older key/attempt counts as "still loading".
  const state: Loadable<T> = result?.token === token ? result.value : { status: 'loading' }
  return [state, useCallback(() => setAttempt((a) => a + 1), [])]
}

export interface Dashboard {
  meta: Meta
  stations: Station[]
  city: CityProfile | null
}

export const useDashboard = () =>
  useLoadable<Dashboard>(
    async () => {
      const [meta, stations, city] = await Promise.all([fetchMeta(), fetchStations(), fetchCity()])
      setTimezone(meta.timezone)
      return { meta, stations, city }
    },
    'dashboard',
  )

export const useStationDetail = (id: number) =>
  useLoadable<StationDetail>(() => fetchStationDetail(id), id)
