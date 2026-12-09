import { expect, test } from './fixtures'
import type { Page } from '@playwright/test'

const lum = ([r, g, b]: number[]) => {
  const c = [r, g, b].map((v) => { const x = v! / 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4 })
  return 0.2126 * c[0]! + 0.7152 * c[1]! + 0.0722 * c[2]!
}
const ratio = (a: number[], b: number[]) => { const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x); return (hi! + 0.05) / (lo! + 0.05) }
const rgba = (css: string) => (css.match(/[\d.]+/g) ?? []).map(Number)

async function colours(page: Page, selector: string) {
  // string form: this project's node tsconfig has no DOM lib
  return page.evaluate(
    `(() => { const s = getComputedStyle(document.querySelector(${JSON.stringify(selector)})); return { color: s.color, bg: s.backgroundColor } })()`,
  ) as Promise<{ color: string; bg: string }>
}

for (const theme of ['light', 'dark'] as const) {
  for (const basemap of ['satellite', 'classic'] as const) {
    for (const [name, size] of [['desktop', { width: 1440, height: 900 }], ['mobile', { width: 390, height: 844 }]] as const) {
      test(`map attribution and zoom buttons stay legible: ${theme} ${basemap} ${name}`, async ({ page }) => {
        await page.addInitScript(([t, b]) => { localStorage.setItem('bajsui.theme', t!); localStorage.setItem('bajsui.basemap', b!) }, [theme, basemap])
        await page.setViewportSize(size)
        await page.goto('/#/view/karta')
        await expect(page.locator('.maplibregl-ctrl-attrib')).toBeVisible()
        const hasLink = (await page.locator('.maplibregl-ctrl-attrib a').count()) > 0 // satellite text has no links
        for (const sel of hasLink ? ['.maplibregl-ctrl-attrib', '.maplibregl-ctrl-attrib a'] : ['.maplibregl-ctrl-attrib']) {
          const { color, bg } = await colours(page, sel === '.maplibregl-ctrl-attrib' ? sel : sel)
          const fg = rgba(color)
          const panel = rgba((await colours(page, '.maplibregl-ctrl-attrib')).bg)
          expect(panel[3] ?? 1, 'attribution background opacity').toBeGreaterThanOrEqual(0.9)
          const r = ratio(fg, panel)
          console.log(`${theme}/${basemap}/${name} ${sel}: ${r.toFixed(2)}:1 (bg ${bg})`)
          expect(r, `${sel} contrast`).toBeGreaterThanOrEqual(4.5)
        }
        const zoom = page.locator('.maplibregl-ctrl-group').first()
        await expect(zoom.getByRole('button', { name: /Zoom in|Povećaj/i })).toBeEnabled()
        const g = rgba((await colours(page, '.maplibregl-ctrl-group')).bg)
        expect(g[3] ?? 1, 'zoom group opacity').toBeGreaterThanOrEqual(0.9)
      })
    }
  }
}
