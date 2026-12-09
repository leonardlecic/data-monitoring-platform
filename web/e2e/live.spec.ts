import AxeBuilder from '@axe-core/playwright'
import { expect, test, FEED_URL } from './fixtures'
import type { Page } from '@playwright/test'
import { EMPTIED, RESTORED, simulatedFeed, snapshotSummary, trackErrors } from './helpers'

const serveFeed = (page: Page, body: unknown = simulatedFeed()) =>
  page.route(FEED_URL, (r) => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(body) }))
const tile = (page: Page, label: string) => page.getByLabel('Sažetak stanica').getByText(label, { exact: true }).locator('xpath=ancestor::div[1]')
const SNAPSHOT_LABEL = /Stanje u zadnjoj snimci/
const DOWN_LABEL = /uživo trenutno nije dostupno/

async function pinPixels(page: Page): Promise<number> {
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

test('by default the feed is unavailable in e2e: snapshot numbers and the "not available" label', async ({ page }) => {
  await page.goto('/#/view/karta')
  await expect(page.getByText(DOWN_LABEL).first()).toBeVisible()
  await expect(page.getByText('Uživo', { exact: true })).toHaveCount(0)
  await expect(tile(page, 's biciklima')).toContainText(String(snapshotSummary.withBikes))
})

test('a simulated feed switches summary, badge, list row and panel to live; statistics stay from the export', async ({ page }) => {
  const errors = trackErrors(page)
  await serveFeed(page)
  await page.goto(`/#/station/${EMPTIED.id}`)
  await expect(page.getByText('Uživo', { exact: true }).first()).toBeVisible()
  await expect(page.getByText(SNAPSHOT_LABEL)).toHaveCount(0)
  // EMPTIED lost its bikes, RESTORED came back from maintenance
  await expect(tile(page, 'bez bicikala')).toContainText(String(snapshotSummary.empty + 1))
  await expect(tile(page, 'na održavanju')).toContainText(String(snapshotSummary.maintenance - 1))
  await expect(tile(page, 's biciklima')).toContainText(String(snapshotSummary.withBikes - 1 + 1))
  const panel = page.getByLabel('Detalji stanice')
  await expect(panel.getByRole('heading', { level: 3, name: /^Stanje uživo · \d\d:\d\d:\d\d$/ })).toBeVisible()
  await expect(panel.getByText('0 bicikala')).toBeVisible()
  await expect(panel.getByText('20 slobodnih mjesta')).toBeVisible()
  await expect(panel.getByText('Nema bicikala')).toBeVisible()
  await expect(panel.getByTestId('best-time')).toBeVisible() // statistics (profile) still there
  // the list row for the restored station is live too
  await page.getByRole('searchbox', { name: 'Pretraži stanice' }).fill(RESTORED.name)
  await expect(page.getByRole('region', { name: 'Popis stanica' }).getByRole('link', { name: new RegExp(RESTORED.name.slice(0, 8)) }).first()).toContainText('6 bicikala')
  expect(errors).toEqual([])
})

test('statistics do not change with live data (KPI tiles equal the export)', async ({ page }) => {
  await page.goto(`/#/station/${EMPTIED.id}`)
  const kpis = page.getByLabel('Detalji stanice').getByRole('region', { name: 'Pokazatelji' })
  await expect(kpis).toBeVisible()
  const offline = await kpis.innerText()
  await serveFeed(page)
  await page.reload()
  await expect(page.getByText('Uživo', { exact: true }).first()).toBeVisible()
  expect(await page.getByLabel('Detalji stanice').getByRole('region', { name: 'Pokazatelji' }).innerText()).toBe(offline)
})

test('pins are drawn with a live feed', async ({ page }) => {
  await serveFeed(page)
  await page.goto('/#/view/karta')
  await expect(page.getByText('Uživo', { exact: true }).first()).toBeVisible()
  await expect.poll(() => pinPixels(page), { timeout: 30_000 }).toBeGreaterThan(500)
})

const failures: [string, (page: Page) => Promise<unknown>][] = [
  ['HTTP 500', (p) => p.route(FEED_URL, (r) => r.fulfill({ status: 500, body: 'x' }))],
  ['garbage body', (p) => p.route(FEED_URL, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '<<not json>>' }))],
  ['wrong shape', (p) => p.route(FEED_URL, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{"countries":"x"}' }))],
  ['network error', (p) => p.route(FEED_URL, (r) => r.abort())],
]
for (const [name, setup] of failures) {
  test(`feed failure (${name}): snapshot label, snapshot numbers and pins stay`, async ({ page }) => {
    await setup(page)
    await page.goto('/#/view/karta')
    await expect(page.getByText(DOWN_LABEL).first()).toBeVisible()
    await expect(page.getByText('Uživo', { exact: true })).toHaveCount(0)
    await expect(tile(page, 's biciklima')).toContainText(String(snapshotSummary.withBikes))
    await expect.poll(() => pinPixels(page), { timeout: 30_000 }).toBeGreaterThan(500)
  })
}

test('a feed that never answers: snapshot label first, "not available" after the 8 s timeout, pins stay', async ({ page }) => {
  await page.route(FEED_URL, () => {})
  await page.goto('/#/view/karta')
  await expect(page.getByText(SNAPSHOT_LABEL).first()).toBeVisible()
  await expect(page.getByText(DOWN_LABEL)).toHaveCount(0)
  await expect(page.getByText(DOWN_LABEL).first()).toBeVisible({ timeout: 20_000 })
  await expect.poll(() => pinPixels(page), { timeout: 30_000 }).toBeGreaterThan(500)
})

test('axe wcag2a/aa with live data (light, desktop and mobile)', async ({ page }) => {
  await serveFeed(page)
  for (const size of [{ width: 1440, height: 900 }, { width: 390, height: 800 }]) {
    await page.setViewportSize(size)
    await page.goto(`/#/station/${EMPTIED.id}`)
    await expect(page.getByText('Uživo', { exact: true }).first()).toBeVisible()
    await page.waitForTimeout(800)
    const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).exclude('.maplibregl-canvas-container').analyze()
    expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).slice(0, 3).join(' | ')}`)).toEqual([])
  }
})
