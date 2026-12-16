import { defineConfig, devices } from '@playwright/test';
import base from './playwright.config';

// User guide screenshots (T88): signs in as each role on the demo data and saves pictures of the
// main pages to docs/user-guide/images/. Rerun after a UI change so the guide stays current:
//   npx playwright test -c playwright.guide.config.ts
export default defineConfig({
  ...base,
  testDir: './tests/guide',
  outputDir: './test-results/guide',
  timeout: 180_000,
  retries: 0,
  workers: 1,
  reporter: 'list',
  use: { ...base.use, screenshot: 'off', trace: 'off' },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], channel: 'chromium', viewport: { width: 1280, height: 800 } } },
  ],
});
