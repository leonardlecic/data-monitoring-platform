import { describe, expect, it } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import CityChart from './city-chart'
import { OverviewBody } from './views'
import { city, meta, stations } from '@/test-fixtures'

const c = city((dow, h) => ({ emptyShare: h === 8 ? (dow === 0 ? 0.4 : 0.1) : 0.05, n: 100 }))
const cell = () => within(within(screen.getByRole('table')).getByText('08:00').closest('tr')!).getAllByRole('cell')[1]!.textContent?.replace(/\s/g, ' ')

describe('CityChart', () => {
  it('renders the titled chart with a text table and follows the weekday toggle', async () => {
    render(<CityChart city={c} />)
    expect(screen.getByRole('heading', { name: 'Udio praznih stanica po satu' })).toBeInTheDocument()
    expect(cell()).toBe('14,3 %') // (0.4*100 + 0.1*600) / 700
    await userEvent.click(screen.getByRole('button', { name: 'ponedjeljak' }))
    expect(cell()).toBe('40 %')
  })
  it('renders nothing when there is no data at all', () => {
    const { container } = render(<CityChart city={city(() => ({ emptyShare: null, avgBikes: null, n: 0 }))} />)
    expect(container).toBeEmptyDOMElement()
  })
})

describe('Overview with the city chart', () => {
  const body = { stations, visible: stations, query: '', selectedId: null }
  it('shows the chart when city data exists', async () => {
    render(<OverviewBody meta={meta} city={c} {...body} />)
    expect(await screen.findByRole('heading', { name: 'Udio praznih stanica po satu' })).toBeInTheDocument()
  })
  it('hides it gracefully (and keeps everything else) when city.json is missing', () => {
    render(<OverviewBody meta={meta} city={null} {...body} />)
    expect(screen.queryByText('Udio praznih stanica po satu')).not.toBeInTheDocument()
    expect(screen.getByText('Razdoblje podataka')).toBeInTheDocument()
    expect(screen.getByText('Sve stanice')).toBeInTheDocument()
  })
})
