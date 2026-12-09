import { lazy, Suspense, useCallback, useMemo, useRef, useState } from 'react'
import { Menu } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet'
import { TooltipProvider } from '@/components/ui/tooltip'
import { ErrorState } from '@/components/states'
import { Sidebar } from '@/components/sidebar'
import { StationPanelBody, type LiveView, type StationsState } from '@/components/station-panel'
import { BasemapSwitch } from '@/components/basemap-switch'
import { useBasemap } from '@/hooks/use-basemap'
import { useDashboard } from '@/hooks/use-data'
import { liveInfo, useLive } from '@/hooks/use-live'
import { mergeLatest } from '@/lib/live'
import { useIsDesktop } from '@/hooks/use-media-query'
import { useLastId, useRestoreFocus } from '@/hooks/use-panel-state'
import { useRoute } from '@/hooks/use-route'
import { useTheme } from '@/hooks/use-theme'
import type { Station } from '@/lib/data'
import { DEFAULT_VIEW, type ViewName } from '@/lib/route'

const MapView = lazy(() => import('@/components/map-view'))
const NO_STATIONS: Station[] = []

export default function App() {
  const [route, navigate] = useRoute()
  const [baseData, retry] = useDashboard()
  const live = useLive()
  // Live values replace only each station's `latest`; every statistic stays from the export.
  const data = useMemo<typeof baseData>(
    () => (baseData.status === 'ready' ? { status: 'ready', data: { ...baseData.data, stations: mergeLatest(baseData.data.stations, live.snapshot) } } : baseData),
    [baseData, live.snapshot],
  )
  const theme = useTheme()
  const [basemap, setBasemap] = useBasemap()
  const isDesktop = useIsDesktop()
  const [query, setQuery] = useState('')
  const [drawer, setDrawer] = useState(false)
  const [mapNotice, setMapNotice] = useState<string | null>(null)
  const noticeTimer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const [view, setView] = useState<ViewName>(DEFAULT_VIEW)

  // A station deep link keeps the last view underneath; only view routes change it.
  if (route.kind === 'view' && route.view !== view) setView(route.view)

  const selectedId = route.kind === 'station' ? route.id : null
  const stations = data.status === 'ready' ? data.data.stations : NO_STATIONS

  const shownId = useLastId(selectedId)
  const shown = stations.find((s) => s.id === shownId)
  const period = data.status === 'ready' ? { from: data.data.meta.from, to: data.data.meta.to } : undefined
  const liveView: LiveView = live.status === 'ok' && shown && live.snapshot.readings.has(shown.id) ? 'live' : live.status === 'unavailable' ? 'unavailable' : 'snapshot'
  const stationsState: StationsState = data.status === 'ready' ? { status: 'ready' } : data
  useRestoreFocus(selectedId !== null, isDesktop)

  // Replace, not push: Back must not reopen a panel that was just closed.
  const closePanel = useCallback(() => navigate({ kind: 'view', view }, { replace: true }), [navigate, view])
  const select = useCallback((id: number) => navigate({ kind: 'station', id }), [navigate])
  const closeDrawer = useCallback(() => setDrawer(false), [])
  // The classic style could not be fetched: fall back to satellite (also in the saved preference) and say so.
  const basemapUnavailable = useCallback(() => {
    setBasemap('satellite')
    setMapNotice('Klasična karta trenutno nije dostupna. Prikazuje se satelitska podloga.')
    clearTimeout(noticeTimer.current)
    noticeTimer.current = setTimeout(() => setMapNotice(null), 10_000)
  }, [setBasemap])

  const sidebar = (onNavigate?: () => void) => (
    <Sidebar
      data={data}
      live={liveInfo(live)}
      onRetry={retry}
      view={view}
      selectedId={selectedId}
      query={query}
      onQuery={setQuery}
      theme={theme}
      onNavigate={onNavigate}
    />
  )

  return (
    <TooltipProvider>
      <a
        href="#main"
        onClick={(e) => {
          e.preventDefault()
          document.getElementById('main')?.focus()
        }}
        className="sr-only z-50 rounded-lg bg-card px-3 py-2 text-sm focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:border"
      >
        Preskoči na kartu
      </a>
      <div className="flex h-dvh w-full overflow-hidden">
        {isDesktop && (
          <aside aria-label="Stanice i navigacija" className="w-80 shrink-0 border-r">
            {sidebar()}
          </aside>
        )}
        <main id="main" tabIndex={-1} className="relative min-w-0 flex-1 outline-none">
          <Suspense fallback={<div className="size-full bg-muted" aria-hidden="true" />}>
            <MapView
              stations={stations}
              selectedId={selectedId}
              theme={theme.resolved}
              basemap={basemap}
              onSelect={select}
              isDesktop={isDesktop}
              layoutKey={`${isDesktop}-${selectedId !== null}`}
              onBasemapUnavailable={basemapUnavailable}
            />
          </Suspense>
          <BasemapSwitch
            value={basemap}
            onChange={setBasemap}
            className="absolute left-[4.25rem] top-[max(0.75rem,env(safe-area-inset-top))] z-10 lg:left-3"
          />
          {mapNotice && (
            <div
              role="status"
              className="absolute bottom-8 left-1/2 z-10 flex max-w-[calc(100%-1.5rem)] -translate-x-1/2 items-center gap-2 rounded-xl border bg-card px-3 py-2 text-sm shadow-md"
            >
              <span>{mapNotice}</span>
              <Button variant="ghost" size="sm" className="h-11 lg:h-8" onClick={() => setMapNotice(null)}>
                Zatvori
              </Button>
            </div>
          )}
          {!isDesktop && (
            <Button
              variant="outline"
              size="icon"
              aria-label="Otvori izbornik"
              onClick={() => setDrawer(true)}
              className="absolute left-3 top-[max(0.75rem,env(safe-area-inset-top))] z-10 size-11 bg-card shadow-none"
            >
              <Menu aria-hidden="true" />
            </Button>
          )}
          {!isDesktop && data.status === 'error' && (
            <div className="absolute inset-x-3 top-20 z-10 mx-auto max-w-sm rounded-xl border bg-card">
              <ErrorState message={data.message} onRetry={retry} />
            </div>
          )}
        </main>
        {isDesktop && selectedId !== null && (
          <aside aria-label="Detalji stanice" className="flex w-[380px] shrink-0 flex-col border-l bg-card">
            <StationPanelBody key={selectedId} station={shown} state={stationsState} onRetry={retry} period={period} liveView={liveView} onClose={closePanel} />
          </aside>
        )}
      </div>
      {!isDesktop && (
        <>
          <Sheet open={drawer} onOpenChange={setDrawer}>
            <SheetContent side="left" initialFocus={() => document.querySelector<HTMLElement>('[data-slot="sheet-close"]')} className="w-[min(22rem,90vw)] max-w-none gap-0 p-0 sm:max-w-none">
              <SheetTitle className="sr-only">Izbornik</SheetTitle>
              <SheetDescription className="sr-only">Pretraga, navigacija i popis stanica</SheetDescription>
              {sidebar(closeDrawer)}
            </SheetContent>
          </Sheet>
          <Sheet open={selectedId !== null} onOpenChange={(o) => !o && closePanel()}>
            <SheetContent side="bottom" showCloseButton={false} className="max-h-[65dvh] gap-0 rounded-t-2xl p-0">
              <SheetTitle className="sr-only">Detalji stanice</SheetTitle>
              <SheetDescription className="sr-only">Stanje iz zadnje snimke i prosjeci za odabranu stanicu</SheetDescription>
              {shownId !== null && (
                <StationPanelBody key={shownId} station={shown} state={stationsState} onRetry={retry} period={period} liveView={liveView} onClose={closePanel} closeOnEscape={false} />
              )}
            </SheetContent>
          </Sheet>
        </>
      )}
    </TooltipProvider>
  )
}
