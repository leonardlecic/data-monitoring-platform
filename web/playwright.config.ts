import { defineConfig } from '@playwright/test'

// Serves the production build with `vite preview`. Locally set E2E_CHROME_PATH to use an installed
// Chrome instead of a downloaded Chromium (useful behind a proxy); CI uses `playwright install chromium`.
const executablePath = process.env.E2E_CHROME_PATH
const port = Number(process.env.E2E_PORT ?? 4180)

export default defineConfig({
  testDir: './e2e',
  timeout: 60_000,
  expect: { timeout: 15_000 },
  fullyParallel: true,
  workers: process.env.CI ? 2 : 3,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : [['list']],
  use: {
    baseURL: `http://localhost:${port}`,
    trace: 'retain-on-failure',
    launchOptions: executablePath ? { executablePath } : {},
  },
  webServer: {
    command: `npm run build && npx vite preview --port ${port} --strictPort --bypass-lock`,
    url: `http://localhost:${port}/`,
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
  },
})
