import { expect, test, type Page } from '@playwright/test'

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

test('pins return after switching the basemap while the new tiles are slow', async ({ page }) => {
  await page.goto('/#/view/karta')
  await expect.poll(() => greenPinPixels(page), { timeout: 30_000 }).toBeGreaterThan(MIN_PIN_PIXELS)
  await page.route(TILES, hang)
  await page.getByRole('group', { name: 'Podloga karte' }).getByRole('button', { name: 'Karta', exact: true }).click()
  await expect.poll(() => greenPinPixels(page), { timeout: 30_000 }).toBeGreaterThan(MIN_PIN_PIXELS)
})
