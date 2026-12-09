import { describe, expect, it } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { AboutDialog } from './about-dialog'
import { meta } from '@/test-fixtures'

describe('AboutDialog', () => {
  it('opens from the footer button and explains the data in Croatian with the coverage numbers', async () => {
    render(<AboutDialog meta={meta} />)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: /O podacima/ }))
    const d = await screen.findByRole('dialog', { name: 'O podacima' })
    for (const t of [/5 minuta/, /Izvor je javni Bajs/, /Europe\/Zagreb/, /održavanju/, /uzoraka/, /praznine/]) {
      expect(within(d).getByText(t)).toBeInTheDocument()
    }
    expect(d).toHaveTextContent('7.401')
    expect(d).toHaveTextContent('1.0.0')
    expect(d).toHaveTextContent(/06\. ?11\. ?2026/)
  })
  it('explains the live data: where it comes from, the direct browser request and what stays from the database', async () => {
    render(<AboutDialog meta={meta} />)
    await userEvent.click(screen.getByRole('button', { name: /O podacima/ }))
    const d = await screen.findByRole('dialog', { name: 'O podacima' })
    expect(d).toHaveTextContent('maps.nextbike.net')
    expect(d).toHaveTextContent(/izravno/)
    expect(d).toHaveTextContent(/IP adresu/)
    expect(d).toHaveTextContent(/Statistike, grafovi i povijest temelje se na prikupljenoj bazi do 08\. ?12\. ?2026/)
  })
  it('closes with Escape and returns focus to the button', async () => {
    render(<AboutDialog meta={meta} />)
    const btn = screen.getByRole('button', { name: /O podacima/ })
    await userEvent.click(btn)
    await screen.findByRole('dialog')
    await userEvent.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(btn).toHaveFocus()
  })
  // The keyboard focus trap is checked in a real browser (e2e/app.spec.ts): jsdom's focus handling
  // differs between Node versions, so a unit test of it is not reliable.
  it('shows a neutral line before data is loaded', async () => {
    render(<AboutDialog meta={null} />)
    await userEvent.click(screen.getByRole('button', { name: /O podacima/ }))
    expect(await screen.findByText('Podaci još nisu učitani.')).toBeInTheDocument()
  })
})
