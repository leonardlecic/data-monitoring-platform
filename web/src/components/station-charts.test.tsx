import { describe, expect, it } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import StationCharts from './station-charts'
import { detail, profile } from '@/test-fixtures'

describe('StationCharts', () => {
  it('exposes a text alternative table and re-aggregates on weekday selection', async () => {
    const d = detail()
    d.profile = profile((dow, hour) => (hour === 8 ? { avgBikes: dow === 0 ? 10 : 0, n: dow === 0 ? 90 : 10 } : {}))
    render(<StationCharts detail={d} />)
    expect(screen.getByRole('heading', { name: 'Prosječna dostupnost po satu' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Zadnji dan' })).toBeInTheDocument()
    const avg = () => within(within(screen.getByRole('table')).getByText('08:00').closest('tr')!).getAllByRole('cell')[1]!.textContent
    expect(avg()).toBe('6') // 900 / 150
    await userEvent.click(screen.getByRole('button', { name: 'ponedjeljak' }))
    expect(avg()).toBe('10')
    await userEvent.click(screen.getByRole('button', { name: 'Cijeli tjedan' }))
    expect(avg()).toBe('6')
  })

  it('shows empty messages when there is no data', () => {
    const d = detail()
    d.profile = profile(() => ({ avgBikes: null, emptyRate: null, n: 0 }))
    d.history = []
    render(<StationCharts detail={d} />)
    expect(screen.getByText('Nema dovoljno podataka za odabrani dan.')).toBeInTheDocument()
    expect(screen.getByText('Nema podataka o povijesti dostupnosti.')).toBeInTheDocument()
  })
})

import { HistoryChart } from './station-charts'

const hist = (hours: number) =>
  Array.from({ length: hours }, (_, i) => ({
    t: new Date(Date.parse('2026-11-06T00:00:00+01:00') + i * 3_600_000).toISOString(), bikes: 3 + (i % 4), empty: 0.1, n: 5,
  }))
const period = { from: '2026-11-06T00:00:00+01:00', to: '2026-12-08T00:00:00+01:00' }

describe('HistoryChart range control', () => {
  it('defaults to "Sve" with the whole-period title and filters on selection', async () => {
    render(<HistoryChart history={hist(32 * 24)} period={period} />)
    expect(screen.getByRole('heading', { name: 'Cijelo razdoblje (32 dana)' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Cijela povijest' })).toHaveAttribute('aria-pressed', 'true')
    await userEvent.click(screen.getByRole('button', { name: 'Zadnjih 7 dana' }))
    expect(screen.getByRole('heading', { name: 'Zadnjih 7 dana' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Zadnjih 7 dana' })).toHaveAttribute('aria-pressed', 'true')
    await userEvent.click(screen.getByRole('button', { name: 'Zadnjih 14 dana' }))
    expect(screen.getByRole('heading', { name: 'Zadnjih 14 dana' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Cijela povijest' }))
    expect(screen.getByRole('heading', { name: 'Cijelo razdoblje (32 dana)' })).toBeInTheDocument()
  })

  it('hides options that are longer than the history and the whole control for short histories', () => {
    const { unmount } = render(<HistoryChart history={hist(10 * 24)} period={period} />)
    expect(screen.getByRole('button', { name: 'Zadnjih 7 dana' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Zadnjih 14 dana' })).not.toBeInTheDocument()
    unmount()
    render(<HistoryChart history={hist(3 * 24)} period={period} />)
    expect(screen.queryByRole('group', { name: 'Razdoblje povijesti' })).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Zadnjih 3 dana' })).toBeInTheDocument()
  })

  it('shows the empty message for an empty history', () => {
    render(<HistoryChart history={[]} period={period} />)
    expect(screen.getByText('Nema podataka o povijesti dostupnosti.')).toBeInTheDocument()
  })
})

describe('best-time line', () => {
  it('appears for a shaped profile and follows the weekday toggle', async () => {
    const d = detail()
    d.profile = profile((dow, h) => ({ avgBikes: dow === 1 ? (h >= 12 && h <= 14 ? 9 : 2) : h >= 7 && h <= 9 ? 9 : 2, emptyRate: 0.1, n: 50 }))
    render(<StationCharts detail={d} />)
    expect(screen.getByTestId('best-time')).toHaveTextContent('Najviše bicikala: 07–09 h')
    await userEvent.click(screen.getByRole('button', { name: 'utorak' }))
    expect(screen.getByTestId('best-time')).toHaveTextContent('Najviše bicikala: 12–14 h')
  })
  it('is absent when there is nothing to say', () => {
    const d = detail()
    d.profile = profile(() => ({ avgBikes: 4, emptyRate: 0.1, n: 50 }))
    render(<StationCharts detail={d} />)
    expect(screen.queryByTestId('best-time')).not.toBeInTheDocument()
  })
})
