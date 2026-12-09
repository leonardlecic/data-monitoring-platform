import { lazy, Suspense, useEffect } from 'react'
import { Star, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ErrorState, Skeleton } from '@/components/states'
import { StatusChip } from '@/components/status'
import { useStationDetail } from '@/hooks/use-data'
import { useFavorites } from '@/hooks/use-favorites'
import type { Station } from '@/lib/data'
import type { Period } from '@/lib/history'
import { fmtDateTime, fmtFreeSpaces, fmtNumber, fmtPercent } from '@/lib/format'
import { classify } from '@/lib/status'

const StationCharts = lazy(() => import('@/components/station-charts'))

function Kpi({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border p-3">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="tabular mt-1 text-xl font-semibold">{value}</dd>
    </div>
  )
}

function ChartsSkeleton() {
  return (
    <div role="status" aria-label="Učitavanje grafova…" className="space-y-4">
      <Skeleton className="h-8" />
      <Skeleton className="h-44" />
      <Skeleton className="h-40" />
    </div>
  )
}

function Charts({ id, period }: { id: number; period?: Period }) {
  const [state, retry] = useStationDetail(id)
  if (state.status === 'loading') return <ChartsSkeleton />
  if (state.status === 'error') return <ErrorState message={state.message} onRetry={retry} />
  return (
    <Suspense fallback={<ChartsSkeleton />}>
      <StationCharts detail={state.data} period={period} />
    </Suspense>
  )
}

export type StationsState = { status: 'loading' } | { status: 'error'; message: string } | { status: 'ready' }

interface Props {
  station: Station | undefined
  /** Status of stations.json: "not found" is only true once it is ready. */
  state?: StationsState
  onRetry?: () => void
  /** Data period from meta.json, used to title the history chart. */
  period?: Period
  onClose: () => void
  /** Desktop panel closes on Escape itself; the mobile sheet already does. */
  closeOnEscape?: boolean
}

const TEXT_INPUT = 'input, select, textarea, [contenteditable=""], [contenteditable="true"], [role="listbox"], [role="menu"]'

export function shouldCloseOnEscape(e: KeyboardEvent): boolean {
  if (e.key !== 'Escape' || e.defaultPrevented) return false
  const t = e.target
  return !(t instanceof Element && t.closest(TEXT_INPUT))
}

function CloseButton({ onClose }: { onClose: () => void }) {
  return (
    <Button variant="ghost" size="icon" className="size-11 lg:size-9" aria-label="Zatvori panel stanice" onClick={onClose}>
      <X aria-hidden="true" />
    </Button>
  )
}

export function StationPanelBody({ station, state = { status: 'ready' }, onRetry, period, onClose, closeOnEscape = true }: Props) {
  const { ids, store } = useFavorites()

  useEffect(() => {
    if (!closeOnEscape) return
    const onKey = (e: KeyboardEvent) => shouldCloseOnEscape(e) && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose, closeOnEscape])

  if (!station) {
    return (
      <div className="flex min-h-0 flex-1 flex-col">
        <header className="flex items-center justify-end border-b p-2">
          <CloseButton onClose={onClose} />
        </header>
        {state.status === 'loading' && (
          <div role="status" aria-label="Učitavanje stanice…" className="space-y-3 p-4">
            <Skeleton className="h-6 w-2/3" />
            <Skeleton className="h-20" />
            <Skeleton className="h-32" />
          </div>
        )}
        {state.status === 'error' && <ErrorState message={state.message} onRetry={onRetry ?? onClose} />}
        {state.status === 'ready' && (
          <p role="alert" className="p-4 text-sm">Stanica nije pronađena. Odaberite stanicu s popisa ili karte.</p>
        )}
      </div>
    )
  }

  const fav = ids.includes(station.id)
  const { latest } = station
  const freeSpaces = fmtFreeSpaces(latest.racks)
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <header className="flex items-start gap-2 border-b p-4">
        <div className="min-w-0 flex-1 space-y-2">
          <h2 className="text-lg font-semibold leading-tight break-words" translate="no">{station.name}</h2>
          <StatusChip status={classify(latest)} />
        </div>
        <Button
          variant="ghost"
          size="icon"
          className="size-11 lg:size-9"
          aria-pressed={fav}
          aria-label={fav ? 'Ukloni iz favorita' : 'Dodaj u favorite'}
          onClick={() => store.toggle(station.id)}
        >
          <Star aria-hidden="true" className={fav ? 'fill-current text-low' : ''} />
        </Button>
        <CloseButton onClose={onClose} />
      </header>
      <div className="min-h-0 flex-1 space-y-6 overflow-y-auto overscroll-contain p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <section aria-labelledby="now-title">
          <h3 id="now-title" className="text-sm font-medium">Trenutno</h3>
          <p className="tabular mt-1 text-2xl font-semibold">
            {fmtNumber(latest.bikes, 0)} <span className="text-base font-normal">bicikala</span>
          </p>
          {freeSpaces && <p className="tabular mt-0.5 text-sm text-muted-foreground">{freeSpaces}</p>}
          <p className="mt-1 text-xs text-muted-foreground">Zadnje očitanje: {fmtDateTime(latest.capturedAt)}</p>
        </section>
        <section aria-label="Pokazatelji">
          <dl className="grid grid-cols-2 gap-2">
            <Kpi label="Udio praznih" value={fmtPercent(station.emptyRate, 1)} />
            <Kpi label="Prosjek bicikala" value={fmtNumber(station.avgBikes, 1, true)} />
            <Kpi label="Na održavanju" value={fmtPercent(station.maintenanceShare, 1)} />
            <Kpi label="Uzoraka" value={fmtNumber(station.samples, 0)} />
          </dl>
        </section>
        <Charts id={station.id} period={period} />
      </div>
    </div>
  )
}
