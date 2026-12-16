import { defineConfig, devices } from '@playwright/test';
import base from './playwright.config';

// Mobile check (T68 / PB-20): runs tests/mobile on an iPhone profile (WebKit, Safari's engine)
// and an Android profile (Chromium, Chrome's engine). It reuses the e2e web servers (fresh
// demo database, offline crawler). Emulation catches layout bugs; it does not replace a
// quick pass on real phones (see docs/project-management/mobile-test-report.md).
export default defineConfig({
  ...base,
  testDir: './tests/mobile',
  outputDir: './test-results/mobile',
  timeout: 120_000,
  retries: 0,
  reporter: 'list',
  use: { ...base.use, screenshot: 'off', trace: 'off' },
  projects: [
    { name: 'iphone-13', use: { ...devices['iPhone 13'] } },
    { name: 'pixel-7', use: { ...devices['Pixel 7'], channel: 'chromium' } },
  ],
});
