import { InfoHint } from '@/components/info-hint'
import { HINT } from '@/lib/hints'
import { lazy, Suspense, useState } from 'react'
import { Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { EmptyState, ErrorState, Skeleton } from '@/components/states'
import { StationRow } from '@/components/station-row'
import { useStationDetail } from '@/hooks/use-data'
import { useFavorites } from '@/hooks/use-favorites'
import type { CityProfile, Meta, Station } from '@/lib/data'
import { DOW_LONG, fmtDate, fmtHour, fmtNumber, fmtPercent } from '@/lib/format'
import type { UsualTime } from '@/lib/favorites'
import { rankEmpty, expectedAt, MIN_SAMPLES } from '@/lib/stats'
import { filterByName } from '@/lib/search'
import { formatHash } from '@/lib/route'
import type { ThemePref } from '@/lib/theme'

interface ListProps {
  stations: Station[]
  selectedId: number | null
  onNavigate?: () => void
  rate?: boolean
  empty?: string
}

export function StationList({ stations, selectedId, onNavigate, rate, empty = 'Nema stanica za zadani upit.' }: ListProps) {
  if (stations.length === 0) return <EmptyState>{empty}</EmptyState>
  return (
    <ul className="space-y-0.5 px-2 pb-4">
      {stations.map((s) => (
        <li key={s.id} className="[contain-intrinsic-size:auto_44px] [content-visibility:auto]">
          <StationRow station={s} selected={s.id === selectedId} rate={rate} onNavigate={onNavigate} />
        </li>
      ))}
    </ul>
  )
}

function Heading({ children }: { children: React.ReactNode }) {
  return <h2 className="px-4 pb-1 pt-3 text-sm font-medium">{children}</h2>
}

interface BodyProps {
  stations: Station[]
  /** Stations after the search filter. */
  visible: Station[]
  query: string
  selectedId: number | null
  onNavigate?: () => void
}

const CityChart = lazy(() => import('@/components/city-chart'))

export function OverviewBody({ meta, city, stations, visible, selectedId, onNavigate }: BodyProps & { meta: Meta; city: CityProfile | null }) {
  const top = rankEmpty(stations).slice(0, 5)
  return (
    <>
      <section aria-labelledby="range-title" className="mx-4 mt-3 rounded-xl border p-3 text-sm">
        <h2 id="range-title" className="font-medium">Razdoblje podataka</h2>
        <p className="tabular mt-1 text-muted-foreground">{fmtDate(meta.from)} – {fmtDate(meta.to)}</p>
        <p className="tabular text-muted-foreground">
          {fmtNumber(meta.snapshots, 0)} snimki · {fmtNumber(meta.stations, 0)} stanica
        </p>
      </section>
      {city && (
        <Suspense fallback={<Skeleton className="mx-4 mt-3 h-52" />}>
          <CityChart city={city} />
        </Suspense>
      )}
      <section aria-labelledby="top-title" className="mt-2">
        <div className="flex items-baseline justify-between pr-4">
          <div className="flex items-center gap-1 pl-4 pt-3">
            <h2 id="top-title" className="pb-1 text-sm font-medium">Najčešće prazne</h2>
            <InfoHint label="Najčešće prazne">{HINT.top}</InfoHint>
          </div>
          <a href={formatHash({ kind: 'view', view: 'prazne' })} className="text-xs text-primary underline-offset-4 hover:underline">
            Sve
          </a>
        </div>
        <StationList stations={top} selectedId={selectedId} onNavigate={onNavigate} rate empty="Još nema dovoljno podataka za poredak." />
      </section>
      <Heading>Sve stanice</Heading>
      <StationList stations={visible} selectedId={selectedId} onNavigate={onNavigate} />
    </>
  )
}

export function MapBody({ visible, query, selectedId, onNavigate }: BodyProps) {
  const [expanded, setExpanded] = useState(false)
  if (!expanded && query.trim() === '') {
    return (
      <div className="space-y-3 p-4 text-sm text-muted-foreground">
        <p>Odaberite pin na karti ili pretražite stanice.</p>
        <Button variant="outline" className="h-11 lg:h-9" onClick={() => setExpanded(true)}>
          Prikaži popis stanica
        </Button>
      </div>
    )
  }
  return <StationList stations={visible} selectedId={selectedId} onNavigate={onNavigate} />
}

export function EmptiestBody({ stations, query, selectedId, onNavigate }: BodyProps) {
  const ranked = rankEmpty(filterByName(stations, query))
  return (
    <>
      <p className="px-4 pt-3 text-xs text-muted-foreground">
        Poredano po udjelu praznih očitanja; samo stanice s najmanje {MIN_SAMPLES} uzoraka.
      </p>
      <div className="pt-2">
        <StationList stations={ranked} selectedId={selectedId} onNavigate={onNavigate} rate empty="Nema stanica za poredak." />
      </div>
    </>
  )
}

const selectCls =
  'h-11 w-full rounded-lg border border-input bg-card px-2 text-sm text-foreground lg:h-9'

function UsualTimeEditor({ station, usual }: { station: Station; usual: UsualTime | undefined }) {
  const { store } = useFavorites()
  const [detail, retry] = useStationDetail(station.id)
  const set = (patch: Partial<UsualTime>) =>
    store.setUsual(station.id, { dow: 0, from: 8, to: 9, ...usual, ...patch })

  if (!usual) {
    return (
      <Button variant="outline" size="sm" className="h-11 lg:h-8" onClick={() => set({})}>
        Postavi uobičajeno vrijeme
      </Button>
    )
  }
  const hours = Array.from({ length: 24 }, (_, h) => h)
  const exp = detail.status === 'ready' ? expectedAt(detail.data.profile, usual.dow, usual.from, usual.to) : null
  const id = `usual-${station.id}`
  return (
    <div className="space-y-2">
      <div className="grid grid-cols-[3fr_2fr_2fr] gap-2">
        <label className="text-xs text-muted-foreground" htmlFor={`${id}-dow`}>
          Dan
          <select id={`${id}-dow`} name={`${id}-dow`} className={selectCls} value={usual.dow} onChange={(e) => set({ dow: Number(e.target.value) })}>
            {DOW_LONG.map((d, i) => <option key={d} value={i}>{d}</option>)}
          </select>
        </label>
        <label className="text-xs text-muted-foreground" htmlFor={`${id}-from`}>
          Od
          <select id={`${id}-from`} name={`${id}-from`} className={selectCls} value={usual.from} onChange={(e) => set({ from: Number(e.target.value) })}>
            {hours.map((h) => <option key={h} value={h}>{fmtHour(h)}</option>)}
          </select>
        </label>
        <label className="text-xs text-muted-foreground" htmlFor={`${id}-to`}>
          Do
          <select id={`${id}-to`} name={`${id}-to`} className={selectCls} value={usual.to} onChange={(e) => set({ to: Number(e.target.value) })}>
            {hours.map((h) => <option key={h} value={h}>{fmtHour(h)}</option>)}
          </select>
        </label>
      </div>
      <div aria-live="polite" className="text-sm">
        {detail.status === 'loading' && <Skeleton className="h-5 w-2/3" />}
        {detail.status === 'error' && <ErrorState message={detail.message} onRetry={retry} />}
        {exp && (exp.n === 0 ? (
          <p className="text-muted-foreground">Nema podataka za to vrijeme.</p>
        ) : (
          <p className="tabular">
            Očekivano: prazno <strong>{fmtPercent(exp.emptyRate)}</strong>, prosjek <strong>{fmtNumber(exp.avgBikes)}</strong> bicikala
            <span className="text-muted-foreground"> ({fmtNumber(exp.n, 0)} uzoraka)</span>
          </p>
        ))}
      </div>
      <Button variant="ghost" size="sm" className="h-11 lg:h-8" onClick={() => store.setUsual(station.id, null)}>
        Ukloni vrijeme
      </Button>
    </div>
  )
}

export function FavoritesBody({ stations, selectedId, onNavigate }: BodyProps) {
  const { ids, usual } = useFavorites()
  const favs = ids.map((id) => stations.find((s) => s.id === id)).filter((s): s is Station => !!s)
  if (favs.length === 0) {
    return <EmptyState>Još nema favorita. Otvorite stanicu i označite zvjezdicu.</EmptyState>
  }
  return (
    <ul className="space-y-2 px-2 py-3">
      {favs.map((s) => (
        <li key={s.id} className="space-y-2 rounded-xl border p-2">
          <StationRow station={s} selected={s.id === selectedId} onNavigate={onNavigate} />
          <div className="px-2 pb-1">
            <UsualTimeEditor station={s} usual={usual[String(s.id)]} />
          </div>
        </li>
      ))}
    </ul>
  )
}

export function SettingsBody({ pref, onTheme }: { pref: ThemePref; onTheme: (p: ThemePref) => void }) {
  const { ids, store } = useFavorites()
  const [confirming, setConfirming] = useState(false)
  return (
    <div className="space-y-6 p-4">
      <section aria-labelledby="theme-title" className="space-y-2">
        <h2 id="theme-title" className="text-sm font-medium">Tema</h2>
        <ToggleGroup
          value={[pref]}
          onValueChange={(v) => v[0] && onTheme(v[0] as ThemePref)}
          variant="outline"
          aria-label="Tema"
          spacing={1}
        >
          <ToggleGroupItem value="light" className="h-11 px-4 lg:h-8">Svijetla</ToggleGroupItem>
          <ToggleGroupItem value="dark" className="h-11 px-4 lg:h-8">Tamna</ToggleGroupItem>
          <ToggleGroupItem value="system" className="h-11 px-4 lg:h-8">Sustav</ToggleGroupItem>
        </ToggleGroup>
      </section>
      <section aria-labelledby="fav-title" className="space-y-2">
        <h2 id="fav-title" className="text-sm font-medium">Favoriti</h2>
        <p className="text-sm text-muted-foreground">Spremljeni su samo u ovom pregledniku ({ids.length}).</p>
        {confirming ? (
          <div className="flex gap-2">
            <Button variant="destructive" className="h-11 lg:h-8" onClick={() => { store.clear(); setConfirming(false) }}>
              Potvrdi brisanje
            </Button>
            <Button variant="outline" className="h-11 lg:h-8" onClick={() => setConfirming(false)}>Odustani</Button>
          </div>
        ) : (
          <Button variant="outline" className="h-11 lg:h-8" disabled={ids.length === 0} onClick={() => setConfirming(true)}>
            <Trash2 aria-hidden="true" /> Očisti favorite
          </Button>
        )}
      </section>
    </div>
  )
}
