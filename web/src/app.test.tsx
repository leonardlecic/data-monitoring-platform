import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import App from './app'
import { clearDetailCache } from '@/lib/data'
import { favoritesStore } from '@/lib/favorites'
import { mobile } from '@/test-utils'
import { detail, jsonResponse, meta, stations } from '@/test-fixtures'

vi.mock('@/components/map-view', () => ({ default: () => <div data-testid="map" /> }))
vi.mock('@/components/station-charts', () => ({
  default: ({ detail: d }: { detail: { name: string } }) => <div data-testid="charts">{d.name}</div>,
}))

type Route = (url: string) => Promise<Response>
const fetchMock = vi.fn<(url: string) => Promise<Response>>()

function deferred<T>() {
  let resolve!: (v: T) => void
  const promise = new Promise<T>((r) => (resolve = r))
  return { promise, resolve }
}

const ok: Route = (url) => {
  if (url.endsWith('meta.json')) return Promise.resolve(jsonResponse(meta))
  if (url.endsWith('stations.json')) return Promise.resolve(jsonResponse({ stations }))
  const id = Number(/stations\/(\d+)\.json/.exec(url)?.[1])
  const st = stations.find((x) => x.id === id)
  return Promise.resolve(jsonResponse(detail(id, st?.name ?? 'x')))
}

beforeEach(() => {
  fetchMock.mockReset()
  clearDetailCache()
  favoritesStore.clear()
  fetchMock.mockImplementation(ok)
  vi.stubGlobal('fetch', fetchMock)
})

describe('App (desktop)', () => {
  it('has landmarks and loads the sidebar summary', async () => {
    render(<App />)
    expect(screen.getByRole('main')).toBeInTheDocument()
    expect(screen.getByRole('navigation', { name: 'Glavna navigacija' })).toBeInTheDocument()
    expect(await screen.findByLabelText('Sažetak stanica')).toBeInTheDocument()
    expect(screen.queryByLabelText('Detalji stanice')).not.toBeInTheDocument()
  })

  it('opens the station panel from a deep link and closes it with Escape (replacing history)', async () => {
    window.location.hash = '#/station/1'
    const replace = vi.spyOn(window.history, 'replaceState')
    render(<App />)
    const panel = await screen.findByLabelText('Detalji stanice')
    expect(await within(panel).findByRole('heading', { level: 2, name: 'ŠPANSKO' })).toBeInTheDocument()
    await userEvent.keyboard('{Escape}')
    expect(replace).toHaveBeenCalledWith(null, '', '#/view/pregled')
    await waitFor(() => expect(screen.queryByLabelText('Detalji stanice')).not.toBeInTheDocument())
    replace.mockRestore()
  })

  it('does not close the panel on Escape typed in the search box', async () => {
    window.location.hash = '#/station/1'
    render(<App />)
    await screen.findByLabelText('Detalji stanice')
    await userEvent.click(screen.getByRole('searchbox'))
    await userEvent.keyboard('{Escape}')
    expect(screen.getByLabelText('Detalji stanice')).toBeInTheDocument()
  })

  it('returns focus to the row that opened the panel when it closes', async () => {
    render(<App />)
    const row = (await screen.findAllByRole('link', { name: /Đakovačka/ }))[0]!
    await userEvent.click(row)
    await screen.findByLabelText('Detalji stanice')
    await userEvent.click(screen.getByRole('button', { name: 'Zatvori panel stanice' }))
    await waitFor(() => expect(screen.queryByLabelText('Detalji stanice')).not.toBeInTheDocument())
    expect(row).toHaveFocus()
  })

  it('shows no not-found alert while stations.json is still loading, then says not found when ready', async () => {
    const d = deferred<Response>()
    fetchMock.mockImplementation((url) => (url.endsWith('stations.json') ? d.promise : ok(url)))
    window.location.hash = '#/station/999'
    render(<App />)
    await screen.findByLabelText('Detalji stanice')
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(screen.getByRole('status', { name: /Učitavanje stanice/ })).toBeInTheDocument()
    d.resolve(jsonResponse({ stations }))
    expect(await screen.findByText(/Stanica nije pronađena/)).toBeInTheDocument()
  })

  it('shows the data error, not "not found", when stations.json fails', async () => {
    fetchMock.mockImplementation((url) => (url.endsWith('stations.json') ? Promise.resolve(new Response('', { status: 500 })) : ok(url)))
    window.location.hash = '#/station/1'
    render(<App />)
    await screen.findByLabelText('Detalji stanice')
    await waitFor(() => expect(screen.getAllByRole('alert').length).toBeGreaterThan(0))
    for (const a of screen.getAllByRole('alert')) expect(a).toHaveTextContent('HTTP 500')
    expect(screen.queryByText(/Stanica nije pronađena/)).not.toBeInTheDocument()
  })

  it('shows an error with retry that recovers when the data cannot be loaded', async () => {
    fetchMock.mockImplementation(() => Promise.resolve(new Response('', { status: 404 })))
    render(<App />)
    expect((await screen.findAllByRole('alert'))[0]).toHaveTextContent('HTTP 404')
    fetchMock.mockImplementation(ok)
    await userEvent.click(screen.getAllByRole('button', { name: /Pokušaj ponovno/ })[0]!)
    expect(await screen.findByLabelText('Sažetak stanica')).toBeInTheDocument()
  })
})

describe('App basemap choice', () => {
  it('defaults to satellite, switches to Karta and persists the choice', async () => {
    render(<App />)
    expect(screen.getByRole('button', { name: 'Satelit' })).toHaveAttribute('aria-pressed', 'true')
    await userEvent.click(screen.getByRole('button', { name: 'Karta' }))
    expect(screen.getByRole('button', { name: 'Karta' })).toHaveAttribute('aria-pressed', 'true')
    expect(localStorage.getItem('bajsui.basemap')).toBe('classic')
  })
  it('restores the stored choice and ignores an invalid one', () => {
    localStorage.setItem('bajsui.basemap', 'classic')
    const { unmount } = render(<App />)
    expect(screen.getByRole('button', { name: 'Karta' })).toHaveAttribute('aria-pressed', 'true')
    unmount()
    localStorage.setItem('bajsui.basemap', 'nonsense')
    render(<App />)
    expect(screen.getByRole('button', { name: 'Satelit' })).toHaveAttribute('aria-pressed', 'true')
  })
  it('does not white-screen when localStorage throws', () => {
    const spy = vi.spyOn(window, 'localStorage', 'get').mockImplementation(() => {
      throw new DOMException('denied', 'SecurityError')
    })
    render(<App />)
    expect(screen.getByRole('button', { name: 'Satelit' })).toHaveAttribute('aria-pressed', 'true')
    spy.mockRestore()
  })
})

describe('App (mobile width)', () => {
  beforeEach(() => mobile())

  it('opens and closes the drawer, and following a link closes it', async () => {
    render(<App />)
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Otvori izbornik' }))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByRole('navigation', { name: 'Glavna navigacija' })).toBeInTheDocument()
    await userEvent.click(within(dialog).getByRole('link', { name: 'Karta' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    await userEvent.click(screen.getByRole('button', { name: 'Otvori izbornik' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Zatvori' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  it('opens and closes the bottom sheet without ever showing the not-found alert (M2)', async () => {
    const seen: string[] = []
    const obs = new MutationObserver(() => {
      if (document.body.textContent?.includes('Stanica nije pronađena')) seen.push('not-found')
    })
    obs.observe(document.body, { childList: true, subtree: true, characterData: true })
    window.location.hash = '#/station/1'
    render(<App />)
    const dialog = await screen.findByRole('dialog')
    expect(await within(dialog).findByRole('heading', { level: 2, name: 'ŠPANSKO' })).toBeInTheDocument()
    await userEvent.click(within(dialog).getByRole('button', { name: 'Zatvori panel stanice' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(window.location.hash).toBe('#/view/pregled')
    obs.disconnect()
    expect(seen).toEqual([])
  })

  it('a stale detail fetch cannot overwrite the newer selection', async () => {
    const a = deferred<Response>()
    const b = deferred<Response>()
    fetchMock.mockImplementation((url) => {
      if (url.endsWith('stations/1.json')) return a.promise
      if (url.endsWith('stations/2.json')) return b.promise
      return ok(url)
    })
    window.location.hash = '#/station/1'
    render(<App />)
    await screen.findByRole('dialog')
    window.location.hash = '#/station/2'
    await screen.findByRole('heading', { level: 2, name: 'Trg bana Jelačića' })
    b.resolve(jsonResponse(detail(2, 'Trg bana Jelačića')))
    expect(await screen.findByTestId('charts')).toHaveTextContent('Trg bana Jelačića')
    a.resolve(jsonResponse(detail(1, 'ŠPANSKO')))
    await new Promise((r) => setTimeout(r, 20))
    expect(screen.getByTestId('charts')).toHaveTextContent('Trg bana Jelačića')
    expect(screen.getAllByTestId('charts')).toHaveLength(1)
  })

  it('retry after a failed station detail fetch loads the charts', async () => {
    fetchMock.mockImplementation((url) => (url.endsWith('stations/1.json') ? Promise.resolve(new Response('', { status: 500 })) : ok(url)))
    window.location.hash = '#/station/1'
    render(<App />)
    const dialog = await screen.findByRole('dialog')
    expect(await within(dialog).findByText(/HTTP 500/)).toBeInTheDocument()
    fetchMock.mockImplementation(ok)
    await userEvent.click(within(dialog).getByRole('button', { name: /Pokušaj ponovno/ }))
    expect(await within(dialog).findByTestId('charts')).toBeInTheDocument()
  })

  it('shows the data error overlay on the map with a working retry', async () => {
    fetchMock.mockImplementation(() => Promise.resolve(new Response('', { status: 500 })))
    render(<App />)
    expect(await screen.findByRole('alert')).toHaveTextContent('HTTP 500')
    fetchMock.mockImplementation(ok)
    await userEvent.click(screen.getByRole('button', { name: /Pokušaj ponovno/ }))
    await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument())
  })
})
