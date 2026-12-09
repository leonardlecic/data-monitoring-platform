import AxeBuilder from '@axe-core/playwright'
import { expect, test } from './fixtures'
import { RICH, trackErrors } from './helpers'

const EMPTY_HINT = /Postotak snimki u kojima je stanica bila bez bicikala/
const hintButton = (page: import('@playwright/test').Page) => page.getByRole('button', { name: 'Objašnjenje: Udio praznih', exact: true })

test('hovering the "i" next to Udio praznih shows the explanation (desktop)', async ({ page }) => {
  const errors = trackErrors(page)
  await page.goto(`/#/station/${RICH.id}`)
  await expect(page.getByTestId('best-time')).toBeVisible() // layout settled (lazy charts loaded) before hovering
  await expect(async () => {
    await page.mouse.move(5, 5)
    await hintButton(page).hover()
    await expect(page.getByText(EMPTY_HINT)).toBeVisible({ timeout: 1500 })
  }).toPass({ timeout: 15_000 })
  await page.mouse.move(5, 5)
  await expect(page.getByText(EMPTY_HINT)).toBeHidden()
  expect(errors).toEqual([])
})

test('keyboard: Enter opens, Escape closes and the station panel stays open', async ({ page }) => {
  await page.goto(`/#/station/${RICH.id}`)
  await hintButton(page).focus()
  await page.keyboard.press('Enter')
  await expect(page.getByText(EMPTY_HINT)).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByText(EMPTY_HINT)).toBeHidden()
  await expect(page.getByLabel('Detalji stanice')).toBeVisible()
})

test.describe('mobile bottom sheet', () => {
  test.use({ viewport: { width: 390, height: 800 }, hasTouch: true })
  test('tap opens the explanation inside the viewport, Escape closes only the hint', async ({ page }) => {
    await page.goto(`/#/station/${RICH.id}`)
    const sheet = page.getByRole('dialog', { name: 'Detalji stanice' })
    await expect(sheet).toBeVisible()
    await hintButton(page).tap()
    const text = page.getByText(EMPTY_HINT)
    await expect(text).toBeVisible()
    const box = (await text.boundingBox())!
    expect(box.x).toBeGreaterThanOrEqual(0)
    expect(box.x + box.width).toBeLessThanOrEqual(390)
    expect(box.y).toBeGreaterThanOrEqual(0)
    await page.keyboard.press('Escape')
    await expect(text).toBeHidden()
    await expect(sheet).toBeVisible()
  })
})

for (const scheme of ['light', 'dark'] as const) {
  for (const [vp, size] of [['desktop', { width: 1440, height: 900 }], ['mobile', { width: 390, height: 800 }]] as const) {
    test(`axe wcag2a/aa with a hint OPEN: ${scheme} ${vp}`, async ({ page }) => {
      await page.setViewportSize(size)
      await page.emulateMedia({ colorScheme: scheme })
      await page.addInitScript((s) => localStorage.setItem('bajsui.theme', s), scheme)
      await page.goto(`/#/station/${RICH.id}`)
      await expect(page.getByTestId('best-time')).toBeVisible()
      await hintButton(page).click()
      await expect(page.getByText(EMPTY_HINT)).toBeVisible()
      await page.waitForTimeout(500)
      const { violations, passes } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).exclude('.maplibregl-canvas-container').analyze()
      expect(passes.some((r) => r.id === 'color-contrast')).toBe(true)
      expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).slice(0, 3).join(' | ')}`)).toEqual([])
    })
  }
}
