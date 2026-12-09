import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import App from './app'
import { clearDetailCache } from '@/lib/data'
import { detail, jsonResponse, meta, stations } from '@/test-fixtures'

vi.mock('@/components/map-view', () => ({
  default: ({ onBasemapUnavailable }: { onBasemapUnavailable?: () => void }) => (
    <button data-testid="map" onClick={onBasemapUnavailable}>karta</button>
  ),
}))

beforeEach(() => {
  clearDetailCache()
  vi.stubGlobal('fetch', vi.fn((url: string) => Promise.resolve(
    url.endsWith('meta.json') ? jsonResponse(meta) : url.endsWith('stations.json') ? jsonResponse({ stations }) : jsonResponse(detail()),
  )))
})

describe('classic basemap unavailable', () => {
  it('falls back to satellite (also in storage), shows a dismissible notice and keeps the app usable', async () => {
    localStorage.setItem('bajsui.basemap', 'classic')
    render(<App />)
    expect(screen.getByRole('button', { name: 'Karta' })).toHaveAttribute('aria-pressed', 'true')
    await userEvent.click(await screen.findByTestId('map')) // the map reports that the style could not load
    expect(screen.getByRole('status')).toHaveTextContent('Klasična karta trenutno nije dostupna')
    expect(screen.getByRole('button', { name: 'Satelit' })).toHaveAttribute('aria-pressed', 'true')
    expect(localStorage.getItem('bajsui.basemap')).toBe('satellite')
    await userEvent.click(screen.getByRole('button', { name: 'Zatvori' }))
    expect(screen.queryByText(/Klasična karta trenutno nije dostupna/)).not.toBeInTheDocument()
  })
})
