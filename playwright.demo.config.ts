import { defineConfig } from '@playwright/test'
import website from './playwright.config'

export default defineConfig({
  ...website,
  testMatch: '**/*.demo.ts',
  // Keep a parallel rehearsal from deleting the public browser suite's traces.
  outputDir: 'test-results-demo',
  webServer: process.env.SHAREKIT_REVIEW_DSN
    ? {
        command: 'node node_modules/next/dist/bin/next start --hostname 127.0.0.1 --port 33209',
        url: 'http://127.0.0.1:33209',
        reuseExistingServer: false,
      }
    : undefined,
  timeout: 25000,
  use: { ...website.use, baseURL: process.env.SHAREKIT_DEMO_ORIGIN, trace: 'off' },
})
