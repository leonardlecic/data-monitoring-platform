import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { StationRow } from './station-row'
import { station } from '@/test-fixtures'

describe('StationRow', () => {
  it('is a link to the station and activates from the keyboard', async () => {
    render(<StationRow station={station({ id: 42, name: 'Test' })} />)
    const row = screen.getByRole('link', { name: /Test/ })
    expect(row).toHaveAttribute('href', '#/station/42')
    await userEvent.tab()
    expect(row).toHaveFocus()
    await userEvent.keyboard('{Enter}')
    expect(window.location.hash).toBe('#/station/42')
  })

  it('shows the count and a text status, not colour alone', () => {
    render(<StationRow station={station({ id: 1, name: 'A', latest: { capturedAt: '2026-12-08T10:00:00Z', bikes: 0, racks: null, maintenance: false } })} />)
    const row = screen.getByRole('link')
    expect(row).toHaveTextContent('0')
    expect(row).toHaveTextContent('Nema bicikala')
    expect(row).not.toHaveTextContent('–') // null free spaces are omitted, no fake capacity
    expect(row).not.toHaveTextContent('mjest')
  })

  it('shows bikes and the free spaces as separate, named values (more bikes than free spaces is fine)', () => {
    render(<StationRow station={station({ id: 1, name: 'A', latest: { capturedAt: '2026-12-08T10:00:00Z', bikes: 24, racks: 22, maintenance: false } })} />)
    const row = screen.getByRole('link')
    expect(row).toHaveTextContent('24 bicikala')
    expect(row).toHaveTextContent('22 slobodna mjesta')
    expect(row).not.toHaveTextContent('24 / 22')
  })

  it('marks the selected row', () => {
    render(<StationRow station={station({ id: 1, name: 'A' })} selected />)
    expect(screen.getByRole('link')).toHaveAttribute('aria-current', 'true')
  })

  it('renders the rate bar variant with a percent', () => {
    render(<StationRow station={station({ id: 1, name: 'A', emptyRate: 0.4 })} rate />)
    expect(screen.getByRole('link')).toHaveTextContent(/40\s%/)
  })
})
