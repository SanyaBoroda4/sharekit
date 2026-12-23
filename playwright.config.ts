import { defineConfig } from '@playwright/test'

const ci = process.env.CI === 'true'
const ciPort = 33207
const ciURL = `http://127.0.0.1:${ciPort}`

export default defineConfig({
  testDir: './tests',
  testMatch: '**/*.spec.ts',
  workers: 1,
  reporter: 'list',
  forbidOnly: ci,
  // Never let a running developer preview stand in for the build being checked.
  webServer: ci
    ? {
        command: `npm start -- --port ${ciPort}`,
        url: ciURL,
        reuseExistingServer: false,
      }
    : undefined,
  use: {
    baseURL: ci ? ciURL : process.env.SHAREKIT_TEST_URL || 'http://127.0.0.1:3217',
    channel: ci ? undefined : process.env.SHAREKIT_BROWSER || 'chrome',
  },
  projects: [
    { name: 'desktop', use: { viewport: { width: 1366, height: 860 } } },
    {
      name: 'phone',
      use: { viewport: { width: 360, height: 800 }, isMobile: true, hasTouch: true },
    },
  ],
})
