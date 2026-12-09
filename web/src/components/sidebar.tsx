import { Bike, Heart, Map as MapIcon, Search, Settings, TrendingDown, LayoutGrid } from 'lucide-react'
import { AboutDialog } from '@/components/about-dialog'
import { Input } from '@/components/ui/input'
import { EmptyState, ErrorState, ListSkeleton, Skeleton } from '@/components/states'
import { EmptiestBody, FavoritesBody, MapBody, OverviewBody, SettingsBody } from '@/components/views'
import type { Dashboard, Loadable } from '@/hooks/use-data'
import type { LiveInfo } from '@/hooks/use-live'
import { InfoHint } from '@/components/info-hint'
import { HINT } from '@/lib/hints'
import { fmtDateTime, fmtNumber, fmtTimeSeconds } from '@/lib/format'
import { filterByName } from '@/lib/search'
import { summarize } from '@/lib/stats'
import { formatHash, VIEW_LABEL, VIEWS, type ViewName } from '@/lib/route'
import type { ThemePref } from '@/lib/theme'
import { cn } from '@/lib/utils'

const NAV_ICON: Record<ViewName, typeof Bike> = {
  pregled: LayoutGrid,
  karta: MapIcon,
  prazne: TrendingDown,
  favoriti: Heart,
  postavke: Settings,
}

interface Props {
  data: Loadable<Dashboard>
  onRetry: () => void
  view: ViewName
  selectedId: number | null
  query: string
  onQuery: (q: string) => void
  theme: { pref: ThemePref; setPref: (p: ThemePref) => void }
  live?: LiveInfo
  /** Called when a link inside the sidebar is followed (closes the mobile drawer). */
  onNavigate?: () => void
}

function Summary({ data, live }: { data: Loadable<Dashboard>; live: LiveInfo }) {
  if (data.status !== 'ready') {
    return <Skeleton className="h-16" />
  }
  const s = summarize(data.data.stations)
  const items = [
    { label: 's biciklima', value: s.active, dot: 'bg-good' },
    { label: 'bez bicikala', value: s.empty, dot: 'bg-empty' },
    { label: 'na održavanju', value: s.maintenance, dot: 'bg-maint' },
  ]
  return (
    <div>
      <p className="mb-1 flex flex-wrap items-center gap-x-1.5 text-xs text-muted-foreground">
        {live.status === 'ok' ? (
          <>
            <span className="rounded-full bg-accent px-1.5 py-0.5 font-medium text-accent-foreground">Uživo</span>
            <span className="tabular">Stanje · {fmtTimeSeconds(live.fetchedAt)}</span>
          </>
        ) : (
          <span>
            Stanje u zadnjoj snimci: {fmtDateTime(data.data.meta.to)}
            {live.status === 'unavailable' && ' (uživo trenutno nije dostupno)'}
          </span>
        )}
        <InfoHint label="Brojke stanica">{live.status === 'ok' ? HINT.summaryLive : HINT.summary}</InfoHint>
      </p>
      <dl aria-label="Sažetak stanica" className="grid grid-cols-3 gap-2">
        {items.map((i) => (
          <div key={i.label} className="flex min-w-0 flex-col-reverse justify-end gap-1.5 rounded-lg border px-2 py-2">
            <dt className="flex items-start gap-1 text-xs leading-tight text-muted-foreground">
              <span aria-hidden="true" className={cn('mt-[3px] size-1.5 shrink-0 rounded-full', i.dot)} />
              <span className="[overflow-wrap:anywhere]">{i.label}</span>
            </dt>
            <dd className="tabular text-lg font-semibold leading-none">{fmtNumber(i.value, 0)}</dd>
          </div>
        ))}
      </dl>
    </div>
  )
}

function Body({ data, onRetry, view, selectedId, query, theme, onNavigate }: Props) {
  if (view === 'postavke') return <SettingsBody pref={theme.pref} onTheme={theme.setPref} />
  if (data.status === 'loading') return <ListSkeleton />
  if (data.status === 'error') return <ErrorState message={data.message} onRetry={onRetry} />
  const { stations, meta, city } = data.data
  if (stations.length === 0) return <EmptyState>Još nema podataka o stanicama.</EmptyState>
  const common = { stations, visible: filterByName(stations, query), query, selectedId, onNavigate }
  switch (view) {
    case 'pregled': return <OverviewBody meta={meta} city={city} {...common} />
    case 'karta': return <MapBody {...common} />
    case 'prazne': return <EmptiestBody {...common} />
    case 'favoriti': return <FavoritesBody {...common} />
  }
}

export function Sidebar(props: Props) {
  const { data, view, query, onQuery, onNavigate } = props
  return (
    <div className="flex h-full flex-col overflow-y-auto overscroll-contain bg-sidebar text-sidebar-foreground">
      <div className="shrink-0 space-y-3 p-4 pt-[max(1rem,env(safe-area-inset-top))]">
        <h1 className="flex items-center gap-2.5 text-lg font-semibold tracking-tight" translate="no">
          <span aria-hidden="true" className="grid size-8 place-items-center rounded-lg bg-primary text-primary-foreground">
            <Bike className="size-[18px]" />
          </span>
          BajsUI
        </h1>
        <div className="relative">
          <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            name="q"
            autoComplete="off"
            spellCheck={false}
            aria-label="Pretraži stanice"
            placeholder="Pretraži stanice…"
            value={query}
            onChange={(e) => onQuery(e.target.value)}
            className="h-11 pl-9 text-base lg:h-9 lg:text-sm"
          />
        </div>
        <Summary data={data} live={props.live ?? { status: 'pending', fetchedAt: null }} />
      </div>
      <nav aria-label="Glavna navigacija" className="shrink-0 px-2">
        <ul className="space-y-0.5">
          {VIEWS.map((v) => {
            const Icon = NAV_ICON[v]
            const active = v === view
            return (
              <li key={v}>
                <a
                  href={formatHash({ kind: 'view', view: v })}
                  aria-current={active ? 'page' : undefined}
                  onClick={onNavigate}
                  className={cn(
                    'flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors hover:bg-muted lg:min-h-9',
                    active && 'bg-accent text-accent-foreground hover:bg-accent',
                  )}
                >
                  <Icon aria-hidden="true" className="size-4" />
                  {VIEW_LABEL[v]}
                </a>
              </li>
            )
          })}
        </ul>
      </nav>
      <div className="mx-4 mt-3 shrink-0 border-t" />
      <section aria-label="Popis stanica" className="min-h-48 flex-1 overflow-y-auto overscroll-contain">
        <Body {...props} />
      </section>
      <footer className="flex shrink-0 items-center justify-between gap-2 border-t px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] text-xs text-muted-foreground">
        <span className="flex min-w-0 flex-col gap-0.5">
          <span translate="no">BajsUI v{__APP_VERSION__}</span>
          {data.status === 'ready' && (
            <span className="tabular truncate">Podaci do: {fmtDateTime(data.data.meta.to)}</span>
          )}
        </span>
        <AboutDialog meta={data.status === 'ready' ? data.data.meta : null} />
      </footer>
    </div>
  )
}
