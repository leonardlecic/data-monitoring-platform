import { expect, test } from './fixtures'
import type { Page } from '@playwright/test'

// Counts pixels of the "has bikes" pin colour (#15803d) in a screenshot, decoded in the page.
async function greenPinPixels(page: Page): Promise<number> {
  const b64 = (await page.locator('main').screenshot()).toString('base64')
  return page.evaluate(`(async () => {
    const img = new Image(); img.src = 'data:image/png;base64,${b64}'; await img.decode()
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height
    const x = c.getContext('2d'); x.drawImage(img, 0, 0)
    const d = x.getImageData(0, 0, c.width, c.height).data
    let n = 0
    for (let i = 0; i < d.length; i += 4) if (Math.abs(d[i] - 21) < 8 && Math.abs(d[i + 1] - 128) < 8 && Math.abs(d[i + 2] - 61) < 8) n++
    return n
  })()`) as Promise<number>
}
const MIN_PIN_PIXELS = 500 // ~150 green pins draw tens of thousands

const TILES = /arcgisonline\.com|cartocdn\.com/
const hang = () => {} // a request that never answers: slow or filtered network
const later = (ms: number) => async (route: { continue: () => Promise<void> }) => {
  await new Promise((r) => setTimeout(r, ms))
  await route.continue().catch(() => {})
}

test('pins are drawn while tiles and glyphs never answer', async ({ page }) => {
  await page.route(TILES, hang)
  await page.goto('/#/view/karta')
  await expect.poll(() => greenPinPixels(page), { timeout: 30_000 }).toBeGreaterThan(MIN_PIN_PIXELS)
})

test('pins are drawn when stations.json arrives after the style loaded but while tiles are still pending', async ({ page }) => {
  await page.route(TILES, later(8000))
  await page.route(/stations\.json$/, later(2500))
  await page.goto('/#/view/karta')
  await expect.poll(() => greenPinPixels(page), { timeout: 30_000 }).toBeGreaterThan(MIN_PIN_PIXELS)
})

const STYLE_JSON = /gl\/(positron|dark-matter)-gl-style\/style\.json/
const classic = (page: Page) => page.getByRole('group', { name: 'Podloga karte' }).getByRole('button', { name: 'Karta', exact: true })
const notice = (page: Page) => page.getByRole('status').filter({ hasText: 'Klasična karta trenutno nije dostupna' })

// A stale canvas frame can still show pins after the style is gone; a resize clears it, so the check
// happens after one, which is what exposed the old behaviour.
async function pinsSurviveResize(page: Page) {
  await page.setViewportSize({ width: 1300, height: 880 })
  await expect.poll(() => greenPinPixels(page), { timeout: 30_000 }).toBeGreaterThan(MIN_PIN_PIXELS)
}

test('classic style JSON that never answers: pins stay, a notice appears, satellite stays selected', async ({ page }) => {
  await page.goto('/#/view/karta')
  await expect.poll(() => greenPinPixels(page), { timeout: 30_000 }).toBeGreaterThan(MIN_PIN_PIXELS)
  await page.route(STYLE_JSON, hang)
  await classic(page).click()
  await expect(notice(page)).toBeVisible({ timeout: 20_000 }) // after the 8 s style timeout
  await expect(page.getByRole('group', { name: 'Podloga karte' }).getByRole('button', { name: 'Satelit' })).toHaveAttribute('aria-pressed', 'true')
  await pinsSurviveResize(page)
})

test('classic style JSON that fails (HTTP 500): pins stay and the notice is shown', async ({ page }) => {
  await page.goto('/#/view/karta')
  await expect.poll(() => greenPinPixels(page), { timeout: 30_000 }).toBeGreaterThan(MIN_PIN_PIXELS)
  await page.route(STYLE_JSON, (r) => r.fulfill({ status: 500, body: 'nope' }))
  await classic(page).click()
  await expect(notice(page)).toBeVisible()
  await pinsSurviveResize(page)
})

test('every tile, glyph and style request hangs: switching to Karta keeps the pins and shows the notice', async ({ page }) => {
  await page.goto('/#/view/karta')
  await expect.poll(() => greenPinPixels(page), { timeout: 30_000 }).toBeGreaterThan(MIN_PIN_PIXELS)
  await page.route(TILES, hang)
  await classic(page).click()
  await expect(notice(page)).toBeVisible({ timeout: 20_000 })
  await pinsSurviveResize(page)
})

test('starting with the classic basemap saved while its style is blocked still shows pins', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('bajsui.basemap', 'classic'))
  await page.route(STYLE_JSON, (r) => r.abort())
  await page.goto('/#/view/karta')
  await expect.poll(() => greenPinPixels(page), { timeout: 30_000 }).toBeGreaterThan(MIN_PIN_PIXELS)
  await expect(notice(page)).toBeVisible()
  await pinsSurviveResize(page)
})

test('on a fast network the switch to Karta works: pins stay, no notice, choice is kept', async ({ page }) => {
  await page.goto('/#/view/karta')
  await expect.poll(() => greenPinPixels(page), { timeout: 30_000 }).toBeGreaterThan(MIN_PIN_PIXELS)
  await classic(page).click()
  await expect(classic(page)).toHaveAttribute('aria-pressed', 'true')
  await pinsSurviveResize(page)
  await expect(notice(page)).toHaveCount(0)
  expect(await page.evaluate(() => localStorage.getItem('bajsui.basemap'))).toBe('classic')
})
