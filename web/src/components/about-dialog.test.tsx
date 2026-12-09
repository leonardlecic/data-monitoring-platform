import { describe, expect, it } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { AboutDialog } from './about-dialog'
import { meta } from '@/test-fixtures'

describe('AboutDialog', () => {
  it('opens from the footer button and explains the data in Croatian with the coverage numbers', async () => {
    render(<AboutDialog meta={meta} />)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: /O podacima/ }))
    const d = await screen.findByRole('dialog', { name: 'O podacima' })
    for (const t of [/5 minuta/, /Nextbike/, /Europe\/Zagreb/, /održavanju/, /uzoraka/, /praznine/]) {
      expect(within(d).getByText(t)).toBeInTheDocument()
    }
    expect(d).toHaveTextContent('7.401')
    expect(d).toHaveTextContent('1.0.0')
    expect(d).toHaveTextContent(/06\. ?11\. ?2026/)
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
  it('traps focus: Tab never reaches content outside the dialog', async () => {
    render(<><button>outside</button><AboutDialog meta={meta} /></>)
    await userEvent.click(screen.getByRole('button', { name: /O podacima/ }))
    const d = await screen.findByRole('dialog')
    // the library moves focus into the dialog asynchronously; tabbing earlier races it on slow machines
    await waitFor(() => expect(d.contains(document.activeElement)).toBe(true))
    for (let i = 0; i < 4; i++) {
      await userEvent.tab()
      const el = document.activeElement as HTMLElement
      // jsdom has no real focus model, so only the guarantee that matters is checked here
      // (the real-browser trap is covered by the e2e test): focus never reaches the outside button
      expect(el, `focus reached: ${el.outerHTML.slice(0, 120)}`).not.toBe(screen.getByText('outside'))
    }
  })
  it('shows a neutral line before data is loaded', async () => {
    render(<AboutDialog meta={null} />)
    await userEvent.click(screen.getByRole('button', { name: /O podacima/ }))
    expect(await screen.findByText('Podaci još nisu učitani.')).toBeInTheDocument()
  })
})
