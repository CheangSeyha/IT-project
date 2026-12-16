// Takes the screenshots for docs/user-guide/README.md. Each shot is optional: a step that fails
// is reported at the end instead of stopping the rest, so one changed button doesn't lose them all.
import { test, type Page } from '@playwright/test';
import path from 'node:path';

const API = 'http://127.0.0.1:8010/api/v1';
const OUT = path.join(__dirname, '../../../docs/user-guide/images');
const missed: string[] = [];

async function settle(page: Page) {
  await page.waitForLoadState('networkidle').catch(() => {});
  await page.waitForTimeout(900); // let entrance animations finish
}

async function shot(page: Page, name: string, steps: () => Promise<void>, fullPage = false) {
  try {
    await steps();
    await settle(page);
    await page.screenshot({ path: path.join(OUT, `${name}.png`), fullPage });
  } catch (e) {
    missed.push(`${name}: ${(e as Error).message.split('\n')[0]}`);
  }
}

async function login(page: Page, email: string) {
  await page.goto('/login');
  await page.locator('#signin-email').fill(email);
  await page.locator('#signin-password').fill('password123');
  await page.locator('form').filter({ has: page.locator('#signin-email') }).locator('button[type="submit"]').click();
  await page.waitForURL(url => !url.pathname.startsWith('/login'), { timeout: 20_000 });
}

async function firstListingId(page: Page, query: string): Promise<number> {
  const res = await page.request.get(`${API}/opportunities?page=1&page_size=1&${query}`);
  return (await res.json()).items[0].id;
}

test.beforeEach(({ page }) => { page.setDefaultTimeout(15_000); });

test.afterAll(() => {
  if (missed.length) console.log(`\nScreenshots not taken:\n- ${missed.join('\n- ')}`);
});

test('visitor', async ({ page }) => {
  await shot(page, 'visitor-01-home', async () => { await page.goto('/'); });
  await shot(page, 'visitor-02-catalog', async () => { await page.goto('/opportunities'); });
  await shot(page, 'visitor-03-filters', async () => { await page.goto('/opportunities?category=scholarship&scope=international'); });
  const id = await firstListingId(page, 'category=scholarship');
  await shot(page, 'visitor-04-detail', async () => { await page.goto(`/opportunities/${id}`); });
  await shot(page, 'visitor-05-signin', async () => { await page.goto('/login'); });
  await shot(page, 'visitor-06-register', async () => { await page.goto('/login?mode=register'); });
  await shot(page, 'visitor-07-khmer', async () => {
    await page.goto('/');
    await page.getByRole('button', { name: 'Switch to Khmer' }).first().click();
  });
});

test('student', async ({ page }) => {
  await login(page, 'student@opphub.kh');
  await shot(page, 'student-01-catalog-match', async () => { await page.goto('/opportunities'); });
  const id = await firstListingId(page, 'category=internship');
  await shot(page, 'student-02-detail-match', async () => { await page.goto(`/opportunities/${id}`); });
  await shot(page, 'student-03-profile', async () => { await page.goto('/profile'); });
  await shot(page, 'student-04-alerts', async () => {
    await page.goto('/profile');
    await page.getByRole('button', { name: 'Match alerts' }).first().click();
  });
  await shot(page, 'student-05-applications', async () => { await page.goto('/applications'); });
  await shot(page, 'student-06-curated', async () => { await page.goto('/curated'); });
});

test('teacher', async ({ page }) => {
  await login(page, 'teacher@opphub.kh');
  await shot(page, 'teacher-01-postings', async () => { await page.goto('/teacher'); });
  await shot(page, 'teacher-02-post-form', async () => { await page.goto('/teacher?new=1'); });
  await shot(page, 'teacher-03-delete-confirm', async () => {
    await page.goto('/teacher');
    await settle(page);
    await page.getByRole('button', { name: /delete/i }).first().click();
  });
  await shot(page, 'teacher-04-lists', async () => { await page.goto('/teacher?tab=lists'); });
  await shot(page, 'teacher-05-new-list', async () => {
    await page.goto('/teacher?tab=lists');
    await settle(page);
    await page.getByRole('button', { name: /new list/i }).first().click();
  });
});

test('staff', async ({ page }) => {
  await login(page, 'staff@opphub.kh');
  await shot(page, 'staff-01-postings', async () => { await page.goto('/staff'); });
  await shot(page, 'staff-02-analytics', async () => { await page.goto('/staff?tab=analytics'); });
});

test('admin', async ({ page }) => {
  await login(page, 'admin@opphub.kh');
  await page.goto('/admin');
  await settle(page);
  await shot(page, 'admin-01-overview', async () => {});
  for (const [name, label] of [
    ['admin-02-data', 'Centralized Data'],
    ['admin-03-sources', 'Sources & Retrieval'],
    ['admin-04-users', 'User Roles & RBAC'],
    ['admin-05-analytics', 'Search Analytics'],
    ['admin-06-logs', 'Ingestion Logs'],
  ] as const) {
    await shot(page, name, async () => { await page.getByRole('button', { name: new RegExp(label) }).first().click(); });
  }
});
