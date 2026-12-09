import { readFileSync } from 'node:fs'
import { expect, type Page } from '@playwright/test'

interface S { id: number; name: string; samples: number; latest: { bikes: number; racks: number | null; maintenance: boolean } }
const stations: S[] = JSON.parse(readFileSync('public/data/stations.json', 'utf-8')).stations
export const STATION_COUNT = stations.length
// a station with plenty of samples has a full profile and a long history
export const RICH = [...stations].sort((a, b) => b.samples - a.samples)[0]!

/** Collects page errors and console errors (resource-load noise from third-party tiles is ignored). */
export function trackErrors(page: Page) {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`))
  page.on('console', (m) => {
    if (m.type() === 'error' && !m.text().includes('Failed to load resource')) errors.push(m.text())
  })
  return errors
}

export async function waitForData(page: Page) {
  await expect(page.getByLabel('Sažetak stanica')).toBeVisible()
}

/**
 * A simulated Bajs feed built from the export, with deliberate differences so live data is visible:
 * `emptied` (had bikes) now has none, `restored` (was in maintenance) is back with 6 bikes.
 */
export const EMPTIED = stations.find((s) => !s.latest.maintenance && s.latest.bikes > 0)!
export const RESTORED = stations.find((s) => s.latest.maintenance)!
export function simulatedFeed() {
  const places = stations.map((s) => {
    if (s.id === EMPTIED.id) return { uid: s.id, name: s.name, spot: true, bikes_available_to_rent: 0, free_racks: 20, maintenance: false }
    if (s.id === RESTORED.id) return { uid: s.id, name: s.name, spot: true, bikes_available_to_rent: 6, free_racks: 4, maintenance: false }
    return { uid: s.id, name: s.name, spot: true, bikes_available_to_rent: s.latest.bikes, free_racks: s.latest.racks, maintenance: s.latest.maintenance }
  })
  places.push({ uid: 999999991, name: 'Nepoznata', spot: true, bikes_available_to_rent: 9, free_racks: 1, maintenance: false })
  return { countries: [{ domain: 'hd', cities: [{ uid: 1172, places }] }] }
}
/** Summary tile numbers the export (snapshot) shows. */
export const snapshotSummary = {
  withBikes: stations.filter((s) => !s.latest.maintenance && s.latest.bikes > 0).length,
  empty: stations.filter((s) => !s.latest.maintenance && s.latest.bikes === 0).length,
  maintenance: stations.filter((s) => s.latest.maintenance).length,
}
