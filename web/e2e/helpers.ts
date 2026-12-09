import { readFileSync } from 'node:fs'
import { expect, type Page } from '@playwright/test'

interface S { id: number; name: string; samples: number }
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
