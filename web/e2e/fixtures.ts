import { test as base, expect } from '@playwright/test'

/** The public Bajs feed. E2E must never reach the real one: results would depend on the live network. */
export const FEED_URL = /maps\.nextbike\.net\/maps\/nextbike-live\.json/

/**
 * Drop-in replacement for Playwright's `test`: every page starts with the live feed unavailable
 * (aborted), so the app shows the collected snapshot and the counts in the specs stay deterministic.
 * A spec that wants a feed registers its own route afterwards (the latest route wins).
 */
export const test = base.extend({
  page: async ({ page }, provide) => {
    await page.route(FEED_URL, (route) => route.abort())
    await provide(page)
  },
})

export { expect }
