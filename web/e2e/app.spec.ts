import { expect, test } from '@playwright/test'
import { RICH, STATION_COUNT, trackErrors, waitForData } from './helpers'

test('loads all stations without errors', async ({ page }) => {
  const errors = trackErrors(page)
  await page.goto('/#/view/karta')
  await waitForData(page)
  await expect(page.getByRole('region', { name: /Karta stanica/ })).toBeVisible()
  await expect(page.locator('canvas.maplibregl-canvas')).toBeVisible()
  await page.getByRole('button', { name: 'Prikaži popis stanica' }).click()
  await expect(page.getByRole('region', { name: 'Popis stanica' }).getByRole('link')).toHaveCount(STATION_COUNT)
  expect(errors).toEqual([])
})

test('station panel via deep link shows KPIs, both charts, range control and best time', async ({ page }) => {
  await page.goto(`/#/station/${RICH.id}`)
  const panel = page.getByLabel('Detalji stanice')
  await expect(panel.getByRole('heading', { level: 2 })).toBeVisible()
  // scoped: the chart's sr-only table also has an 'Udio praznih' header
  const kpis = panel.getByRole('region', { name: 'Pokazatelji' })
  for (const k of ['Udio praznih', 'Prosjek bicikala', 'Na održavanju', 'Uzoraka']) await expect(kpis.getByText(k, { exact: true })).toBeVisible()
  await expect(panel.getByRole('heading', { name: 'Prosječna dostupnost po satu' })).toBeVisible()
  await expect(panel.locator('#history-title')).toContainText(/Cijelo razdoblje|Zadnjih/)
  await expect(panel.getByRole('group', { name: 'Razdoblje povijesti' })).toBeVisible()
  await expect(panel.getByTestId('best-time')).toContainText('Najviše bicikala')
  await panel.getByRole('button', { name: 'Zadnjih 7 dana' }).click()
  await expect(panel.locator('#history-title')).toHaveText('Zadnjih 7 dana')
  await page.keyboard.press('Escape')
  await expect(panel).toBeHidden()
})

test('station panel via the list', async ({ page }) => {
  await page.goto('/#/view/prazne')
  await waitForData(page)
  await page.getByRole('region', { name: 'Popis stanica' }).getByRole('link').first().click()
  await expect(page).toHaveURL(/#\/station\/\d+$/)
  await expect(page.getByLabel('Detalji stanice').getByRole('heading', { level: 2 })).toBeVisible()
})

test('favorites flow survives a reload', async ({ page }) => {
  await page.goto(`/#/station/${RICH.id}`)
  await page.getByRole('button', { name: 'Dodaj u favorite' }).click()
  await page.goto('/#/view/favoriti')
  await page.getByRole('button', { name: 'Postavi uobičajeno vrijeme' }).click()
  await expect(page.getByRole('region', { name: 'Popis stanica' }).getByText(/Očekivano/)).toBeVisible()
  await page.reload()
  await expect(page.getByRole('region', { name: 'Popis stanica' }).getByRole('link', { name: new RegExp(RICH.name.slice(0, 6)) })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Popis stanica' }).getByText(/Očekivano/)).toBeVisible()
})

test('basemap switch persists across reload', async ({ page }) => {
  await page.goto('/')
  const group = page.getByRole('group', { name: 'Podloga karte' })
  await expect(group.getByRole('button', { name: 'Satelit' })).toHaveAttribute('aria-pressed', 'true')
  await group.getByRole('button', { name: 'Karta', exact: true }).click()
  await page.reload()
  await expect(page.getByRole('group', { name: 'Podloga karte' }).getByRole('button', { name: 'Karta', exact: true })).toHaveAttribute('aria-pressed', 'true')
})

test('O podacima dialog opens, explains and closes with Escape', async ({ page }) => {
  await page.goto('/')
  await waitForData(page)
  await page.getByRole('button', { name: /O podacima/ }).click()
  const d = page.getByRole('dialog', { name: 'O podacima' })
  await expect(d).toContainText('Europe/Zagreb')
  await expect(d).toContainText('Snimki')
  await page.keyboard.press('Escape')
  await expect(d).toBeHidden()
})

test('O podacima dialog traps keyboard focus and returns it on close', async ({ page }) => {
  await page.goto('/')
  await waitForData(page)
  const opener = page.getByRole('button', { name: /O podacima/ })
  await opener.click()
  const d = page.getByRole('dialog', { name: 'O podacima' })
  await expect(d).toBeVisible()
  for (let i = 0; i < 6; i++) {
    await page.keyboard.press('Tab')
    await expect(d.locator(':focus')).toHaveCount(1)
  }
  await page.keyboard.press('Escape')
  await expect(d).toBeHidden()
  await expect(opener).toBeFocused()
})

test.describe('mobile', () => {
  test.use({ viewport: { width: 390, height: 800 } })
  test('drawer and bottom sheet', async ({ page }) => {
    const errors = trackErrors(page)
    await page.goto('/')
    await page.getByRole('button', { name: 'Otvori izbornik' }).click()
    const drawer = page.getByRole('dialog')
    await expect(drawer.getByRole('navigation', { name: 'Glavna navigacija' })).toBeVisible()
    await drawer.getByRole('link', { name: 'Najčešće prazne' }).click()
    await expect(drawer).toBeHidden()
    await page.goto(`/#/station/${RICH.id}`)
    const sheet = page.getByRole('dialog')
    await expect(sheet.getByRole('heading', { name: RICH.name })).toBeVisible()
    await sheet.getByRole('button', { name: 'Zatvori panel stanice' }).click()
    await expect(sheet).toBeHidden()
    expect(errors).toEqual([])
  })
})
