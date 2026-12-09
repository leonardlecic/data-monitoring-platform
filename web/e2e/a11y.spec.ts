import AxeBuilder from '@axe-core/playwright'
import { expect, test } from './fixtures'
import type { Page } from '@playwright/test'
import { RICH, waitForData } from './helpers'

const TAGS = ['wcag2a', 'wcag2aa']
const views: [string, string][] = [
  ['pregled', '/#/view/pregled'],
  ['stanica', `/#/station/${RICH.id}`],
  ['favoriti', '/#/view/favoriti'],
  ['postavke', '/#/view/postavke'],
]

async function scan(page: Page) {
  // The map canvas and maplibre's own controls are third-party widgets; the sidebar list is the
  // keyboard/screen-reader alternative, so the canvas is excluded from the scan.
  return new AxeBuilder({ page }).withTags(TAGS).exclude('.maplibregl-canvas-container').analyze()
}

for (const scheme of ['light', 'dark'] as const) {
  for (const [vp, size] of [['desktop', { width: 1440, height: 900 }], ['mobile', { width: 390, height: 800 }]] as const) {
    test.describe(`${scheme} ${vp}`, () => {
      test.use({ viewport: size, colorScheme: scheme })
      for (const [name, url] of views) {
        test(`axe wcag2a/aa: ${name}`, async ({ page }) => {
          await page.addInitScript((s) => localStorage.setItem('bajsui.theme', s), scheme)
          await page.goto(url)
          await waitForData(page).catch(() => undefined) // sidebar summary lives in the drawer on mobile
          if (vp === 'mobile' && name !== 'stanica') {
            await page.getByRole('button', { name: 'Otvori izbornik' }).click()
            await page.waitForTimeout(400)
          }
          if (name === 'stanica') await expect(page.getByTestId('best-time')).toBeVisible()
          if (name === 'favoriti') {
            await page.evaluate((id) => localStorage.setItem('bajsui.favorites', JSON.stringify({ ids: [id], usual: {} })), RICH.id)
            await page.reload()
            if (vp === 'mobile') await page.getByRole('button', { name: 'Otvori izbornik' }).click()
            await page.waitForTimeout(600)
          }
          await page.waitForTimeout(1200)
          const { violations, passes, incomplete } = await scan(page)
          // guard against a silently empty scan: the contrast rule must have actually evaluated nodes
          expect(passes.some((r) => r.id === 'color-contrast') || incomplete.some((r) => r.id === 'color-contrast')).toBe(true)
          expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).slice(0, 4).join(' | ')} (${v.nodes[0]?.failureSummary?.split('\n')[1] ?? ''})`)).toEqual([])
        })
      }
    })
  }
}
