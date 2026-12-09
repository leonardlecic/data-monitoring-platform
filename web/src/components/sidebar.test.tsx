import { describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Sidebar } from './sidebar'
import type { Dashboard, Loadable } from '@/hooks/use-data'
import type { ViewName } from '@/lib/route'
import { meta, stations } from '@/test-fixtures'

const ready: Loadable<Dashboard> = { status: 'ready', data: { meta, stations, city: null } }

function setup(over: Partial<Parameters<typeof Sidebar>[0]> = {}) {
  const props = {
    data: ready, onRetry: vi.fn(), view: 'pregled' as ViewName, selectedId: null, query: '', onQuery: vi.fn(),
    theme: { pref: 'system' as const, setPref: vi.fn() }, ...over,
  }
  return { ...render(<Sidebar {...props} />), props }
}

describe('Sidebar', () => {
  it('renders the wordmark, summary numbers, nav and footer', () => {
    setup()
    expect(screen.getByRole('heading', { level: 1, name: 'BajsUI' })).toBeInTheDocument()
    const dl = screen.getByLabelText('Sažetak stanica')
    expect(within(dl).getByText('s biciklima').closest('div')).toHaveTextContent('3')
    expect(within(dl).getByText('bez bicikala').closest('div')).toHaveTextContent('1')
    expect(within(dl).getByText('na održavanju').closest('div')).toHaveTextContent('1')
    const nav = screen.getByRole('navigation', { name: 'Glavna navigacija' })
    for (const l of ['Pregled', 'Karta', 'Najčešće prazne', 'Favoriti', 'Postavke']) {
      expect(within(nav).getByRole('link', { name: l })).toBeInTheDocument()
    }
    expect(within(nav).getByRole('link', { name: 'Pregled' })).toHaveAttribute('aria-current', 'page')
    expect(screen.getByText(/^BajsUI v1\.0\.0/)).toBeInTheDocument()
    expect(screen.getByText(/Podaci do: .*16:07/)).toBeInTheDocument()
  })

  it('nav links are deep links', () => {
    setup()
    expect(screen.getByRole('link', { name: 'Favoriti' })).toHaveAttribute('href', '#/view/favoriti')
  })

  it('forwards search input', async () => {
    const { props } = setup()
    await userEvent.type(screen.getByRole('searchbox', { name: 'Pretraži stanice' }), 's')
    expect(props.onQuery).toHaveBeenCalledWith('s')
  })

  it('filters the list diacritics-insensitively', () => {
    setup({ view: 'karta', query: 'spansko' })
    const list = screen.getByRole('region', { name: 'Popis stanica' })
    expect(within(list).getAllByRole('link', { name: /ŠPANSKO/ }).length).toBeGreaterThan(0)
    expect(within(list).queryByRole('link', { name: /Đakovačka/ })).not.toBeInTheDocument()
  })

  it('shows an empty message when nothing matches', () => {
    setup({ query: 'zzzz' })
    expect(screen.getAllByText('Nema stanica za zadani upit.').length).toBeGreaterThan(0)
  })

  it('shows skeletons while loading and an error with retry', async () => {
    const { rerender, props } = setup({ data: { status: 'loading' } })
    expect(screen.getByRole('status', { name: /Učitavanje/ })).toBeInTheDocument()
    rerender(<Sidebar {...props} data={{ status: 'error', message: 'Podaci nisu dostupni (HTTP 404).' }} />)
    expect(screen.getByRole('alert')).toHaveTextContent('HTTP 404')
    await userEvent.click(screen.getByRole('button', { name: /Pokušaj ponovno/ }))
    expect(props.onRetry).toHaveBeenCalled()
  })

  it('shows an empty state for an empty stations list', () => {
    setup({ data: { status: 'ready', data: { meta, stations: [], city: null } } })
    expect(screen.getByText('Još nema podataka o stanicama.')).toBeInTheDocument()
  })

  it('ranks only stations with enough samples in the empties view', () => {
    setup({ view: 'prazne' })
    const list = screen.getByRole('region', { name: 'Popis stanica' })
    const names = within(list).getAllByRole('link').map((a) => a.textContent)
    expect(names).toHaveLength(3)
    expect(names[0]).toContain('ŠPANSKO')
    expect(within(list).queryByText(/Mali uzorak/)).not.toBeInTheDocument()
  })

  it('closes the drawer through onNavigate when a link is followed', async () => {
    const onNavigate = vi.fn()
    setup({ onNavigate })
    await userEvent.click(screen.getByRole('link', { name: 'Karta' }))
    expect(onNavigate).toHaveBeenCalled()
  })
})
