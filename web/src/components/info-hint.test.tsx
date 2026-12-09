import { describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { InfoHint } from './info-hint'
import { HINT } from '@/lib/hints'
import { OverviewBody } from './views'
import { Sidebar } from './sidebar'
import { StationPanelBody } from './station-panel'
import StationCharts from './station-charts'
import CityChart from './city-chart'
import { city, detail, jsonResponse, meta, profile, station, stations } from '@/test-fixtures'
import type { Dashboard, Loadable } from '@/hooks/use-data'

const btn = (label: string) => screen.getByRole('button', { name: `Objašnjenje: ${label}` })

describe('InfoHint', () => {
  it('is a labelled button that is closed by default and shows no text', () => {
    render(<InfoHint label="Udio praznih">Tekst objašnjenja</InfoHint>)
    expect(btn('Udio praznih')).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByText('Tekst objašnjenja')).not.toBeInTheDocument()
  })

  it('opens on click and closes on a second click', async () => {
    render(<InfoHint label="X">Tekst objašnjenja</InfoHint>)
    await userEvent.click(btn('X'))
    expect(await screen.findByText('Tekst objašnjenja')).toBeInTheDocument()
    expect(btn('X')).toHaveAttribute('aria-expanded', 'true')
    await userEvent.click(btn('X'))
    await waitFor(() => expect(screen.queryByText('Tekst objašnjenja')).not.toBeInTheDocument())
  })

  it('opens from the keyboard (Enter) and closes with Escape', async () => {
    render(<InfoHint label="X">Tekst objašnjenja</InfoHint>)
    await userEvent.tab()
    expect(btn('X')).toHaveFocus()
    await userEvent.keyboard('{Enter}')
    expect(await screen.findByText('Tekst objašnjenja')).toBeInTheDocument()
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByText('Tekst objašnjenja')).not.toBeInTheDocument())
  })

  it('opens on hover', async () => {
    render(<InfoHint label="X">Tekst objašnjenja</InfoHint>)
    await userEvent.hover(btn('X'))
    expect(await screen.findByText('Tekst objašnjenja')).toBeInTheDocument()
  })

  it('closes on an outside press', async () => {
    render(<><InfoHint label="X">Tekst objašnjenja</InfoHint><button>drugo</button></>)
    await userEvent.click(btn('X'))
    await screen.findByText('Tekst objašnjenja')
    await userEvent.click(screen.getByRole('button', { name: 'drugo' }))
    await waitFor(() => expect(screen.queryByText('Tekst objašnjenja')).not.toBeInTheDocument())
  })
})

describe('every place renders its hint', () => {
  it('station panel: four KPI tiles, current state and free spaces', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(jsonResponse(detail()))))
    render(<StationPanelBody station={station({ id: 1, name: 'A' })} onClose={() => {}} />)
    for (const l of ['Udio praznih', 'Prosjek bicikala', 'Na održavanju', 'Uzoraka', 'Stanje stanice', 'Slobodna mjesta']) {
      expect(btn(l)).toBeInTheDocument()
    }
    await userEvent.click(btn('Udio praznih'))
    expect(await screen.findByText(HINT.emptyRate)).toBeInTheDocument()
  })

  it('KPI hint keeps the tile label readable (dt text is unchanged)', () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(jsonResponse(detail()))))
    render(<StationPanelBody station={station({ id: 1, name: 'A' })} onClose={() => {}} />)
    expect(screen.getByText('Udio praznih').tagName).toBe('DT')
    expect(screen.getByText('Udio praznih').nextElementSibling?.tagName).toBe('DD')
  })

  it('charts: hourly, history and best time', () => {
    const d = detail()
    d.profile = profile((_dow, h) => ({ avgBikes: h === 8 ? 9 : 2, emptyRate: 0.1, n: 40 }))
    render(<StationCharts detail={d} />)
    for (const l of ['Prosječna dostupnost po satu', 'Povijest broja bicikala', 'Najbolje vrijeme']) expect(btn(l)).toBeInTheDocument()
  })

  it('city chart', () => {
    render(<CityChart city={city()} />)
    expect(btn('Udio praznih stanica po satu')).toBeInTheDocument()
  })

  it('overview and ranking headers', () => {
    const body = { stations, visible: stations, query: '', selectedId: null }
    render(<OverviewBody meta={meta} city={null} {...body} />)
    expect(btn('Najčešće prazne')).toBeInTheDocument()
  })

  it('sidebar summary has one hint for the three tiles, outside the heading-less list', () => {
    const ready: Loadable<Dashboard> = { status: 'ready', data: { meta, stations, city: null } }
    render(<Sidebar data={ready} onRetry={() => {}} view="karta" selectedId={null} query="" onQuery={() => {}} theme={{ pref: 'system', setPref: () => {} }} />)
    expect(screen.getAllByRole('button', { name: /Objašnjenje: Brojke stanica/ })).toHaveLength(1)
    expect(within(screen.getByLabelText('Sažetak stanica')).queryByRole('button')).not.toBeInTheDocument()
  })

  it('hint texts match the real rules', () => {
    expect(HINT.top).toContain('100 snimki')
    expect(HINT.latest).toContain('1–2 bicikla')
    expect(HINT.bestTime).toContain('20')
  })
})
