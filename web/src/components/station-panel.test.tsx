import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { StationPanelBody } from './station-panel'
import { FavoritesBody, SettingsBody } from './views'
import { clearDetailCache } from '@/lib/data'
import { favoritesStore } from '@/lib/favorites'
import { detail, jsonResponse, station, stations } from '@/test-fixtures'

vi.mock('@/components/station-charts', () => ({
  default: ({ detail: d }: { detail: { name: string } }) => <div data-testid="charts">grafovi {d.name}</div>,
}))

const fetchMock = vi.fn()
beforeEach(() => {
  fetchMock.mockReset()
  clearDetailCache()
  favoritesStore.clear()
  vi.stubGlobal('fetch', fetchMock)
})

const s = station({ id: 1, name: 'ŠPANSKO', emptyRate: 0.4234, avgBikes: 3.5, maintenanceShare: 0.05, samples: 1234 })

describe('StationPanelBody', () => {
  it('omits free spaces when the feed gives none (no fake capacity)', () => {
    const none = { ...s, latest: { ...s.latest, racks: null } }
    render(<StationPanelBody station={none} onClose={() => {}} />)
    expect(screen.getByText('bicikala')).toBeInTheDocument()
    expect(screen.queryByText(/mjest/)).not.toBeInTheDocument()
  })

  it('renders name, status, now-values and the four KPI tiles', async () => {
    fetchMock.mockResolvedValue(jsonResponse(detail()))
    render(<StationPanelBody station={s} onClose={() => {}} />)
    expect(screen.getByRole('heading', { level: 2, name: 'ŠPANSKO' })).toBeInTheDocument()
    expect(screen.getByText('Ima bicikala')).toBeInTheDocument()
    expect(screen.getByText((_, el) => el?.tagName === 'P' && /^5\s+bicikala$/.test(el.textContent ?? ''))).toBeInTheDocument()
    expect(screen.getByText('12 slobodnih mjesta')).toBeInTheDocument()
    expect(screen.queryByText(/\/\s*12/)).not.toBeInTheDocument() // free spaces are not a capacity
    expect(screen.getByText(/Snimljeno: .*16:07 · podaci nisu uživo/)).toBeInTheDocument()
    expect(screen.queryByText('Trenutno')).not.toBeInTheDocument()
    expect(screen.getByText('Udio praznih').nextSibling).toHaveTextContent(/42,3\s%/)
    expect(screen.getByText('Prosjek bicikala').nextSibling).toHaveTextContent('3,5')
    expect(screen.getByText('Na održavanju').nextSibling).toHaveTextContent(/5,0\s%|5\s%/)
    expect(screen.getByText('Uzoraka').nextSibling).toHaveTextContent('1.234')
    expect(await screen.findByTestId('charts')).toHaveTextContent('ŠPANSKO')
  })

  it('shows null KPIs as dashes', () => {
    fetchMock.mockReturnValue(new Promise(() => {}))
    render(<StationPanelBody station={{ ...s, emptyRate: null, avgBikes: null, samples: 0 }} onClose={() => {}} />)
    expect(screen.getByText('Udio praznih').nextSibling).toHaveTextContent('–')
    expect(screen.getByText('Prosjek bicikala').nextSibling).toHaveTextContent('–')
  })

  it('shows a loading skeleton, then an error with a working retry', async () => {
    fetchMock.mockResolvedValueOnce(new Response('x', { status: 500 }))
    render(<StationPanelBody station={s} onClose={() => {}} />)
    expect(screen.getByRole('status', { name: /Učitavanje grafova/ })).toBeInTheDocument()
    expect(await screen.findByRole('alert')).toHaveTextContent('HTTP 500')
    fetchMock.mockResolvedValue(jsonResponse(detail()))
    await userEvent.click(screen.getByRole('button', { name: /Pokušaj ponovno/ }))
    expect(await screen.findByTestId('charts')).toBeInTheDocument()
  })

  it('shows a not-found state for an unknown station and can be closed', async () => {
    const onClose = vi.fn()
    render(<StationPanelBody station={undefined} onClose={onClose} />)
    expect(screen.getByRole('alert')).toHaveTextContent('Stanica nije pronađena')
    await userEvent.click(screen.getByRole('button', { name: 'Zatvori panel stanice' }))
    expect(onClose).toHaveBeenCalled()
  })

  it('closes on Escape and via the close button', async () => {
    fetchMock.mockReturnValue(new Promise(() => {}))
    const onClose = vi.fn()
    render(<StationPanelBody station={s} onClose={onClose} />)
    await userEvent.keyboard('{Escape}')
    await userEvent.click(screen.getByRole('button', { name: 'Zatvori panel stanice' }))
    expect(onClose).toHaveBeenCalledTimes(2)
  })
})

describe('favorites flow', () => {
  it('star toggles aria-pressed and persists', async () => {
    fetchMock.mockReturnValue(new Promise(() => {}))
    render(<StationPanelBody station={s} onClose={() => {}} />)
    const star = screen.getByRole('button', { name: 'Dodaj u favorite' })
    expect(star).toHaveAttribute('aria-pressed', 'false')
    await userEvent.click(star)
    expect(screen.getByRole('button', { name: 'Ukloni iz favorita' })).toHaveAttribute('aria-pressed', 'true')
    expect(JSON.parse(localStorage.getItem('bajsui.favorites')!).ids).toEqual([1])
  })

  it('lists favourites, lets the user set a usual time and shows the expected values', async () => {
    favoritesStore.toggle(1)
    fetchMock.mockResolvedValue(jsonResponse(detail()))
    const body = { stations, visible: stations, query: '', selectedId: null }
    render(<FavoritesBody {...body} />)
    expect(screen.getByRole('link', { name: /ŠPANSKO/ })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Postavi uobičajeno vrijeme' }))
    // default Monday 08:00-09:00; fixture: Monday 08 has avg 2 / empty 50 % (n 20), 09 has avg 4 / 10 % (n 10)
    await waitFor(() => expect(screen.getByText(/Očekivano/)).toBeInTheDocument())
    expect(screen.getByText(/Očekivano/)).toHaveTextContent(/prazno\s*37\s%/) // 11/30
    expect(screen.getByText(/Očekivano/)).toHaveTextContent(/prosjek\s*2,7/) // (2*20+4*10)/30
    await userEvent.selectOptions(screen.getByLabelText('Dan'), '3')
    await waitFor(() => expect(screen.getByText(/Očekivano/)).toHaveTextContent(/prazno\s*10\s%/))
    await userEvent.click(screen.getByRole('button', { name: 'Ukloni vrijeme' }))
    expect(screen.getByRole('button', { name: 'Postavi uobičajeno vrijeme' })).toBeInTheDocument()
  })

  it('shows an empty state without favourites and ignores favourites missing from the data', () => {
    favoritesStore.toggle(999)
    render(<FavoritesBody stations={stations} visible={stations} query="" selectedId={null} />)
    expect(screen.getByText(/Još nema favorita/)).toBeInTheDocument()
  })

  it('settings clear favourites only after confirmation', async () => {
    favoritesStore.toggle(1)
    render(<SettingsBody pref="system" onTheme={() => {}} />)
    await userEvent.click(screen.getByRole('button', { name: /Očisti favorite/ }))
    expect(favoritesStore.getState().ids).toEqual([1])
    await userEvent.click(screen.getByRole('button', { name: 'Potvrdi brisanje' }))
    expect(favoritesStore.getState().ids).toEqual([])
  })

  it('settings change the theme', async () => {
    const onTheme = vi.fn()
    render(<SettingsBody pref="system" onTheme={onTheme} />)
    await userEvent.click(screen.getByRole('button', { name: 'Tamna' }))
    expect(onTheme).toHaveBeenCalledWith('dark')
  })
})

describe('StationPanelBody while stations.json is not ready (M1)', () => {
  it('shows a skeleton, not a not-found alert, while loading', () => {
    render(<StationPanelBody station={undefined} state={{ status: 'loading' }} onClose={() => {}} />)
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(screen.getByRole('status', { name: /Učitavanje stanice/ })).toBeInTheDocument()
  })
  it('shows the real error with a retry when loading failed', async () => {
    const onRetry = vi.fn()
    render(<StationPanelBody station={undefined} state={{ status: 'error', message: 'Podaci nisu dostupni (HTTP 500).' }} onRetry={onRetry} onClose={() => {}} />)
    expect(screen.getByRole('alert')).toHaveTextContent('HTTP 500')
    expect(screen.queryByText(/nije pronađena/)).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: /Pokušaj ponovno/ }))
    expect(onRetry).toHaveBeenCalled()
  })
  it('says not found only when ready', () => {
    render(<StationPanelBody station={undefined} state={{ status: 'ready' }} onClose={() => {}} />)
    expect(screen.getByRole('alert')).toHaveTextContent('Stanica nije pronađena')
  })
})

describe('StationPanelBody details', () => {
  it('shows the average with one decimal even for whole numbers (E)', () => {
    fetchMock.mockReturnValue(new Promise(() => {}))
    render(<StationPanelBody station={{ ...s, avgBikes: 3 }} onClose={() => {}} />)
    expect(screen.getByText('Prosjek bicikala').nextSibling).toHaveTextContent('3,0')
  })
  it('does not close on Escape typed inside an input, and honours closeOnEscape=false', async () => {
    fetchMock.mockReturnValue(new Promise(() => {}))
    const onClose = vi.fn()
    const { rerender } = render(
      <>
        <input aria-label="q" />
        <StationPanelBody station={s} onClose={onClose} />
      </>,
    )
    await userEvent.click(screen.getByLabelText('q'))
    await userEvent.keyboard('{Escape}')
    expect(onClose).not.toHaveBeenCalled()
    rerender(<StationPanelBody station={s} onClose={onClose} closeOnEscape={false} />)
    await userEvent.keyboard('{Escape}')
    expect(onClose).not.toHaveBeenCalled()
  })
})
