import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import App from './app'
import { Sidebar } from '@/components/sidebar'
import { StationPanelBody } from '@/components/station-panel'
import { clearDetailCache } from '@/lib/data'
import type { Dashboard, Loadable } from '@/hooks/use-data'
import { detail, jsonResponse, meta, station, stations } from '@/test-fixtures'

vi.mock('@/components/map-view', () => ({ default: () => <div data-testid="map" /> }))
vi.mock('@/components/station-charts', () => ({ default: () => <div data-testid="charts" /> }))

const ready: Loadable<Dashboard> = { status: 'ready', data: { meta, stations, city: null } }
const sidebar = (live: Parameters<typeof Sidebar>[0]['live']) =>
  render(<Sidebar data={ready} live={live} onRetry={() => {}} view="karta" selectedId={null} query="" onQuery={() => {}} theme={{ pref: 'system', setPref: () => {} }} />)

describe('sidebar caption', () => {
  it('before the first answer: the snapshot label, nothing live', () => {
    sidebar({ status: 'pending', fetchedAt: null })
    expect(screen.getByText(/Stanje u zadnjoj snimci: /)).toBeInTheDocument()
    expect(screen.queryByText('Uživo')).not.toBeInTheDocument()
    expect(screen.queryByText(/uživo trenutno nije dostupno/)).not.toBeInTheDocument()
  })
  it('live OK: the Uživo badge with the time of the answer', () => {
    sidebar({ status: 'ok', fetchedAt: '2026-12-09T10:07:42.000Z' })
    expect(screen.getByText('Uživo')).toBeInTheDocument()
    expect(screen.getByText(/Stanje · 11:07:42/)).toBeInTheDocument() // Europe/Zagreb, winter time
    expect(screen.queryByText(/zadnjoj snimci/)).not.toBeInTheDocument()
  })
  it('live failing: the snapshot label says live is not available', () => {
    sidebar({ status: 'unavailable', fetchedAt: null })
    expect(screen.getByText(/Stanje u zadnjoj snimci: .*\(uživo trenutno nije dostupno\)/)).toBeInTheDocument()
    expect(screen.queryByText('Uživo')).not.toBeInTheDocument()
  })
})

describe('station panel labels', () => {
  const s = station({ id: 1, name: 'A', latest: { capturedAt: '2026-12-09T10:07:42.000Z', bikes: 4, racks: 6, maintenance: false } })
  beforeEach(() => vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(jsonResponse(detail())))))
  it('live: heading with the time and the Uživo badge', () => {
    render(<StationPanelBody station={s} liveView="live" onClose={() => {}} />)
    expect(screen.getByRole('heading', { level: 3, name: 'Stanje uživo · 11:07:42' })).toBeInTheDocument()
    expect(screen.getByText('Uživo')).toBeInTheDocument()
    expect(screen.queryByText(/podaci nisu uživo/)).not.toBeInTheDocument()
  })
  it('snapshot: never claims to be live', () => {
    render(<StationPanelBody station={s} onClose={() => {}} />)
    expect(screen.getByRole('heading', { level: 3, name: 'Stanje u zadnjoj snimci' })).toBeInTheDocument()
    expect(screen.getByText(/podaci nisu uživo/)).toBeInTheDocument()
    expect(screen.queryByText('Uživo')).not.toBeInTheDocument()
  })
  it('live feed down: snapshot with the unavailable note', () => {
    render(<StationPanelBody station={s} liveView="unavailable" onClose={() => {}} />)
    expect(screen.getByText(/Snimljeno: .*\(uživo trenutno nije dostupno\)/)).toBeInTheDocument()
  })
})

describe('App with a live feed', () => {
  // export: stations 1 (5 bikes), 2 (0), 3 (2), 4 (maintenance), 5; the feed empties station 1 and fixes 4
  const feed = (places: unknown[]) => ({ countries: [{ domain: 'hd', cities: [{ uid: 1172, places }] }] })
  const p = (uid: number, bikes: number, maintenance = false, racks: number | null = 9) => ({ uid, spot: true, bikes_available_to_rent: bikes, free_racks: racks, maintenance })

  function stub(liveImpl: () => Promise<Response>) {
    vi.stubGlobal('fetch', vi.fn((url: string) => {
      if (url.includes('nextbike')) return liveImpl()
      if (url.endsWith('meta.json')) return Promise.resolve(jsonResponse(meta))
      if (url.endsWith('stations.json')) return Promise.resolve(jsonResponse({ stations }))
      return Promise.resolve(jsonResponse(detail(1, 'ŠPANSKO')))
    }))
  }
  beforeEach(() => {
    clearDetailCache()
    window.location.hash = '#/view/karta'
  })

  it('switches summary, badge and the panel numbers to live while the statistics stay from the export', async () => {
    stub(() => Promise.resolve(new Response(JSON.stringify(feed([p(1, 0), p(2, 7), p(4, 3, false), p(999, 50)])))))
    window.location.hash = '#/station/1'
    render(<App />)
    expect((await screen.findAllByText('Uživo', { selector: 'span' })).length).toBeGreaterThanOrEqual(1)
    const dl = screen.getByLabelText('Sažetak stanica')
    // snapshot: 3 with bikes (1,3,5), 1 empty (2), 1 maintenance (4). Live: 1 -> 0, 2 -> 7, 4 -> back in service with 3
    await waitFor(() => expect(within(dl).getByText('bez bicikala').closest('div')).toHaveTextContent('1'))
    expect(within(dl).getByText('s biciklima').closest('div')).toHaveTextContent('4') // 2,3,4,5
    expect(within(dl).getByText('na održavanju').closest('div')).toHaveTextContent('0')
    const panel = screen.getByLabelText('Detalji stanice')
    expect(await within(panel).findByRole('heading', { level: 3, name: /^Stanje uživo · \d\d:\d\d:\d\d$/ })).toBeInTheDocument()
    expect(within(panel).getByText('9 slobodnih mjesta')).toBeInTheDocument()
    // statistics are untouched (fixture station 1: samples 900, emptyRate 0.4)
    expect(within(panel).getByText('Uzoraka').closest('div')).toHaveTextContent('900')
    expect(within(panel).getByText('Udio praznih').closest('div')).toHaveTextContent(/40\s?%/)
  })

  it('with a failing feed it shows the snapshot and says live is unavailable', async () => {
    stub(() => Promise.reject(new TypeError('offline')))
    render(<App />)
    expect(await screen.findByText(/uživo trenutno nije dostupno/)).toBeInTheDocument()
    expect(screen.queryByText('Uživo', { selector: 'span' })).not.toBeInTheDocument()
    const dl = screen.getByLabelText('Sažetak stanica')
    expect(within(dl).getByText('s biciklima').closest('div')).toHaveTextContent('3')
  })

  it('with garbage from the feed it behaves the same', async () => {
    stub(() => Promise.resolve(new Response('{"countries": 5}')))
    render(<App />)
    expect(await screen.findByText(/uživo trenutno nije dostupno/)).toBeInTheDocument()
  })
})
