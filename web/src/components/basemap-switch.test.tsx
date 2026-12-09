import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { BasemapSwitch } from './basemap-switch'

describe('BasemapSwitch', () => {
  it('is a labelled group of two toggle buttons reflecting the current value', () => {
    render(<BasemapSwitch value="satellite" onChange={() => {}} />)
    const group = screen.getByRole('group', { name: 'Podloga karte' })
    expect(group).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Satelit' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'Karta' })).toHaveAttribute('aria-pressed', 'false')
    expect(screen.getByRole('button', { name: 'Karta' }).className).toContain('min-h-11') // 44px touch target
  })
  it('switches by click and by keyboard', async () => {
    const onChange = vi.fn()
    render(<BasemapSwitch value="satellite" onChange={onChange} />)
    await userEvent.click(screen.getByRole('button', { name: 'Karta' }))
    expect(onChange).toHaveBeenCalledWith('classic')
    await userEvent.tab()
    await userEvent.tab()
    await userEvent.keyboard('{Enter}')
    expect(onChange).toHaveBeenCalledTimes(2)
  })
})
