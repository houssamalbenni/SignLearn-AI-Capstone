import { defineConfig } from '@playwright/test'
export default defineConfig({
  testDir: './e2e', workers: 1, fullyParallel: false, timeout: 120000,
  // Earlier educational specs assert retired written-only activities. Preserved as historical specifications.
  testMatch: ['application.spec.ts','multi-model.spec.ts','sign-language.spec.ts','redesign.spec.ts'],
  expect: { timeout: 15000 },
  reporter: [['list'], ['json', { outputFile: process.env.SIGNLEARN_TEST_REPORT??'../.runtime/test-evidence/browser-results.json' }]],
  use: { baseURL: 'http://127.0.0.1:5173', channel: 'chrome', headless: true, screenshot: 'only-on-failure', trace: 'retain-on-failure' },
  outputDir: '../.runtime/playwright',
})
