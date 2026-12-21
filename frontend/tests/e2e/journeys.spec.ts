// End-to-end: real browser + real Next.js app + real FastAPI backend (fresh demo database).
import { test, expect, type Page } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

const API = 'http://127.0.0.1:8010/api/v1';

// The sign-in inputs have stable ids (and matching <label htmlFor>), so restyling
// placeholders or copy doesn't break every test that needs a logged-in user.
async function submitLogin(page: Page, email: string, password: string) {
  await page.goto('/login');
  await page.locator('#signin-email').fill(email);
  await page.locator('#signin-password').fill(password);
  await page.locator('form').filter({ has: page.locator('#signin-email') })
    .locator('button[type="submit"]').click();
}

// Signs in and waits until the app has left /login, i.e. the session is stored.
// (Waiting for a user's name is not enough: the login page's demo cards show those names too.)
async function login(page: Page, email: string, password = 'password123') {
  await submitLogin(page, email, password);
  await page.waitForURL(url => !url.pathname.startsWith('/login'), { timeout: 15_000 });
}

/** The newest 6-digit code the backend "emailed" to this address (dev outbox, see playwright.config.ts). */
function emailedCode(email: string): string {
  const file = path.join(process.env.OPPHUB_E2E_OUTBOX_DIR ?? '', 'outbox.jsonl');
  const mails = fs.readFileSync(file, 'utf8').trim().split('\n').map(line => JSON.parse(line));
  const mail = mails.reverse().find((m: { to: string }) => m.to === email);
  return /\b(\d{6})\b/.exec(mail.body)![1];
}

const bookmarkSaved = (page: Page) =>
  page.waitForResponse(r => r.url().includes('/tracking/bookmarks/') && r.request().method() === 'POST' && r.ok());

// UI-17: filters live in a modal opened by the filter icon button.
const openFilters = async (page: Page) => {
  await page.locator('#work-catalog').getByRole('button', { name: /^Filters/ }).click();
  return page.getByRole('dialog', { name: 'Filters' });
};

const card = (page: Page, title: string) =>
  page.locator('#work-catalog').locator('article.group', { hasText: title }).first();

test.describe('visitor (not logged in)', () => {
  test('sees no match scores and the match filter is disabled', async ({ page }) => {
    await page.goto('/opportunities');
    await expect(page.getByText('Chevening Master\'s Scholarship 2027').first()).toBeVisible();
    await expect(page.getByTitle(/% match with your profile/)).toHaveCount(0);
    const filters = await openFilters(page);
    await expect(filters.getByLabel('High profile match only')).toBeDisabled();
  });

  test('sees listings from the backend', async ({ page }) => {
    await page.goto('/opportunities');
    await expect(page.getByText('Chevening Master\'s Scholarship 2027').first()).toBeVisible();
    await expect(page.getByRole('link', { name: /sign in/i }).first()).toBeVisible();
  });

  test('Overseas filter shows only international listings', async ({ page }) => {
    await page.goto('/opportunities');
    const filters = await openFilters(page);
    await filters.getByRole('button', { name: 'Overseas' }).click();
    await filters.getByRole('button', { name: /^Show \d+ listings/ }).click();
    await expect(filters).toBeHidden();
    // Filters live in the URL, so the search can be shared.
    await expect(page).toHaveURL(/scope=international/);
    await expect(page.locator('#work-catalog').getByText('Overseas', { exact: true }).first()).toBeVisible();
    await expect(page.getByText('Senior Full-Stack Developer (FastAPI & Next.js)')).toHaveCount(0);
    await expect(page.getByText('Chevening Master\'s Scholarship 2027').first()).toBeVisible();
  });

  test('bookmarking asks the visitor to sign in', async ({ page }) => {
    await page.goto('/opportunities');
    await page.getByTitle('Save Bookmark').first().click();
    await expect(page.getByText(/sign in|log in|register/i).first()).toBeVisible();
    // nothing saved, visitor still has no session
    expect(await page.evaluate(() => localStorage.getItem('opphub_token'))).toBeNull();
  });
});

test.describe('login', () => {
  test('wrong password shows an error and stays on /login', async ({ page }) => {
    await submitLogin(page, 'student@opphub.kh', 'wrong-password');
    await expect(page.getByText('Invalid email or password')).toBeVisible();
    await expect(page).toHaveURL(/\/login/);
  });

  test('student logs in, sees their name, then logs out', async ({ page }) => {
    await login(page, 'student@opphub.kh');
    await expect(page).toHaveURL('/opportunities');
    await expect(page.getByText('Sokha Chan').first()).toBeVisible();
    await page.getByTitle('Sign Out').click();
    await expect(page).toHaveURL('/');
    await expect(page.getByRole('link', { name: /sign in/i }).first()).toBeVisible();
    expect(await page.evaluate(() => localStorage.getItem('opphub_token'))).toBeNull();
  });
});

// US-16 (docs/testing/student-verify-cv-test-plan.md)
test.describe('email verification', () => {
  test('student verifies email after sign-up', async ({ page }) => {
    const email = `pw-verify-${Date.now()}@student.kh`;
    await page.goto('/login?mode=register&role=student');
    const form = page.locator('form').filter({ has: page.getByPlaceholder('e.g. Sothea Meng') });
    await form.getByPlaceholder('e.g. Sothea Meng').fill('PW Verify');
    await form.getByPlaceholder('name@institution.edu.kh').fill(email);
    await form.locator('input[type="password"]').first().fill('Verify12345');
    await form.locator('button[type="submit"]').click();

    await expect(page).toHaveURL(/\/verify-email/, { timeout: 15_000 });
    await expect(page.getByRole('heading', { name: 'Verify your email' })).toBeVisible();

    await page.getByLabel('Verification code').fill(emailedCode(email));
    await page.getByRole('button', { name: 'Verify', exact: true }).click();

    await expect(page).toHaveURL(/\/onboarding/, { timeout: 15_000 });
    await expect(page.getByText(/Verify your email to bookmark/)).toHaveCount(0);
    await page.getByRole('link', { name: 'Skip for now' }).click();
    await expect(page).toHaveURL(/\/opportunities$/);
  });

  test('an unverified student sees the banner and is sent to verify on sign-in', async ({ page, request }) => {
    const email = `pw-unverified-${Date.now()}@student.kh`;
    await request.post(`${API}/auth/register`, { data: { email, password: 'Verify12345', full_name: 'PW Later' } });
    await submitLogin(page, email, 'Verify12345');
    await expect(page).toHaveURL(/\/verify-email/, { timeout: 15_000 });
    await page.getByRole('button', { name: 'Browse first' }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Verify your email to save listings' })).toBeVisible();
  });
});

test.describe('student journey', () => {
  test.beforeEach(async ({ page }) => {
    await login(page, 'student@opphub.kh');
    await expect(page.getByText('Sokha Chan').first()).toBeVisible();
  });

  test('sees real match scores and can filter to high matches', async ({ page, request }) => {
    const token = await page.evaluate(() => localStorage.getItem('opphub_token'));
    const highMatches = (await (await request.get(`${API}/opportunities?min_match=60`, {
      headers: { Authorization: `Bearer ${token}` },
    })).json()).total;
    expect(highMatches).toBeGreaterThan(0);

    const filters = await openFilters(page);
    await filters.getByLabel('High profile match only').check();
    await page.keyboard.press('Escape');
    // 10 cards load first (UI-20), so the line reads "Showing N" or "Showing 10 of N".
    await expect(page.getByText(/Showing/).first()).toContainText(
      highMatches > 10 ? `Showing 10 of ${highMatches} listings` : `Showing ${highMatches} listings`
    );
    await expect(card(page, 'Software Engineering Intern (Summer 2027)').getByTitle(/% match with your profile/)).toBeVisible();
    await expect(page.getByText('Digital Marketing & Content Intern')).toHaveCount(0);

    // The modal explains the score instead of a made-up 85%.
    await card(page, 'Software Engineering Intern (Summer 2027)').getByRole('button', { name: /details/i }).click();
    await page.getByRole('button', { name: /Profile Match \(\d+%\)/ }).click();
    await expect(page.getByText('Skills you have:')).toBeVisible();
  });

  test('bookmark is saved on the server and survives a reload', async ({ page }) => {
    const target = card(page, 'Chevening Master\'s Scholarship 2027');
    // The icon flips before the server answers (optimistic UI), so wait for the save itself;
    // reloading earlier can cancel the request and lose the bookmark.
    await Promise.all([bookmarkSaved(page), target.getByTitle('Save Bookmark').click()]);
    await expect(target.getByTitle('Remove Bookmark')).toBeVisible();
    await page.reload();
    await expect(card(page, 'Chevening Master\'s Scholarship 2027').getByTitle('Remove Bookmark')).toBeVisible();
    // clean up
    await Promise.all([
      bookmarkSaved(page),
      card(page, 'Chevening Master\'s Scholarship 2027').getByTitle('Remove Bookmark').click(),
    ]);
  });

  test('a saved listing shows on the Saved page', async ({ page }) => {
    const title = 'MEXT Japanese Government Postgraduate Research Scholarship';
    await Promise.all([bookmarkSaved(page), card(page, title).getByTitle('Save Bookmark').click()]);
    await page.getByRole('navigation', { name: 'Main' }).first().getByRole('link', { name: /saved/i }).click();
    await expect(page.getByRole('heading', { name: 'Saved', level: 1 })).toBeVisible();
    // The Saved page lists cards in <main>, not in the catalogue's #work-catalog.
    const savedCard = page.locator('main article.group', { hasText: title });
    await expect(savedCard).toBeVisible();
    // clean up (the same POST toggles the bookmark off)
    await Promise.all([bookmarkSaved(page), savedCard.getByTitle('Remove Bookmark').click()]);
    await expect(savedCard).toHaveCount(0);
  });
});

test.describe('role pages', () => {
  test('admin sees the user list on /admin', async ({ page }) => {
    await login(page, 'admin@opphub.kh');
    await expect(page).toHaveURL(/\/admin/);
    await expect(page.getByText('System Health & Crawl Metrics')).toBeVisible();
    await page.getByRole('button', { name: /user roles & rbac/i }).click();
    await expect(page.getByText('student@opphub.kh').first()).toBeVisible({ timeout: 15_000 });
  });

  test('staff can open the staff dashboard', async ({ page }) => {
    await login(page, 'staff@opphub.kh');
    await expect(page).toHaveURL(/\/staff/);
    await expect(page.getByRole('heading', { name: 'My postings' })).toBeVisible();
    await expect(page.locator('body')).not.toContainText('Application error');
  });

  // UI-15 / UI-16: post, edit and delete through the shared form and confirm dialog
  test('staff posts, edits and deletes their own listing', async ({ page }) => {
    await login(page, 'staff@opphub.kh');
    await page.goto('/staff?new=1');
    const form = page.getByRole('dialog', { name: 'Post opportunity' });
    const title = `PW Posting ${Date.now()}`;
    await form.getByLabel('Title').fill(title);
    await form.getByLabel('Employer or organization').fill('E2E Org');
    await form.getByLabel('Description').fill('Made by Playwright');
    await form.getByLabel('Deadline').fill('2099-06-30');
    await form.getByRole('button', { name: 'Post opportunity' }).click();
    const row = page.getByRole('listitem').filter({ hasText: title });
    await expect(row).toBeVisible();
    await expect(row.getByText('Waiting for admin review')).toBeVisible(); // PR-13: hidden from students until approved

    await row.getByRole('button', { name: 'Edit' }).click();
    const edit = page.getByRole('dialog', { name: 'Edit opportunity' });
    await edit.getByLabel('Title').fill(`${title} (edited)`);
    await edit.getByRole('button', { name: 'Save changes' }).click();
    const edited = page.getByRole('listitem').filter({ hasText: `${title} (edited)` });
    await expect(edited).toBeVisible();

    await edited.getByRole('button', { name: 'Delete' }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Delete' }).click();
    await expect(page.getByRole('listitem').filter({ hasText: title })).toHaveCount(0);
  });
});

test.describe('catalogue', () => {
  // UI-11: a shared link restores the search
  test('opens with the filters from the URL', async ({ page, request }) => {
    const scholarships = (await (await request.get(`${API}/opportunities?category=scholarship`)).json()).total;
    await page.goto('/opportunities?category=scholarship');
    await expect(page.getByRole('group', { name: 'Category' }).getByRole('button', { name: /^Scholarship/, pressed: true }).first()).toBeVisible();
    await expect(page.getByText(/Showing/).first()).toContainText(`Showing ${scholarships} listings`);
    await expect(page.getByText('Senior Full-Stack Developer (FastAPI & Next.js)')).toHaveCount(0);
  });

  // UI-19: the sort menu sits next to the filter button and is kept in the URL.
  test('sorts listings A to Z and by soonest deadline', async ({ page, request }) => {
    const az = (await (await request.get(`${API}/opportunities?sort=title_asc&page_size=1`)).json()).items[0].title;
    await page.goto('/opportunities');
    await page.getByLabel('Sort listings').selectOption('title_asc');
    await expect(page).toHaveURL(/sort=title_asc/);
    await expect(page.locator('#work-catalog article.group').first()).toContainText(az);

    const soonest = (await (await request.get(`${API}/opportunities?sort=deadline&page_size=1`)).json()).items[0].title;
    await page.getByLabel('Sort listings').selectOption('deadline');
    await expect(page).toHaveURL(/sort=deadline/);
    await expect(page.locator('#work-catalog article.group').first()).toContainText(soonest);
  });

  // FE-01 (fixed): listings load 10 at a time as you scroll (see the pagination test at the end).
  test('shows every listing, not only the first 10', async ({ page, request }) => {
    const total = (await (await request.get(`${API}/opportunities`)).json()).total;
    expect(total).toBeGreaterThan(10);
    await page.goto('/opportunities');
    await expect(page.getByText(/Showing/).first()).toContainText(String(total), { timeout: 10_000 });
  });
});

// FE-07 (fixed in Sprint 2): Teacher/Staff sign-ups now wait for admin approval.
test.describe('access control', () => {
  test('choosing Staff at sign-up explains it needs admin approval', async ({ page }) => {
    await page.goto('/login?mode=register&role=staff');
    await expect(page.getByRole('note')).toContainText('need admin approval');
  });

  test('a Staff sign-up gets student access until an admin approves', async ({ request }) => {
    const email = `pw-staff-${Date.now()}@x.kh`;
    const res = await request.post(`${API}/auth/register`, {
      data: { email, password: 'Staff12345', full_name: 'PW Staff', role: 'staff' },
    });
    const body = await res.json();
    expect(body.role).toBe('student');
    expect(body.requested_role).toBe('staff');
  });

  test('a logged-out visitor on /staff is sent to login and back', async ({ page }) => {
    await page.goto('/staff');
    await expect(page).toHaveURL(/\/login\?next=%2Fstaff/);
    // Sign in on this page (not via login(), which would drop the ?next= parameter).
    await page.locator('#signin-email').fill('staff@opphub.kh');
    await page.locator('#signin-password').fill('password123');
    await page.locator('form').filter({ has: page.locator('#signin-email') })
      .locator('button[type="submit"]').click();
    await expect(page).toHaveURL(/\/staff$/);
  });

  test('a student opening /admin is sent home', async ({ page }) => {
    await login(page, 'student@opphub.kh');
    await expect(page.getByText('Sokha Chan').first()).toBeVisible();
    await page.goto('/admin');
    await expect(page).toHaveURL(/\/$/);
  });
});

test.describe('staff analytics', () => {
  test('a student search shows up in the staff dashboard', async ({ page, browser }) => {
    await login(page, 'student@opphub.kh');
    await page.getByRole('searchbox', { name: 'Search opportunities' }).fill('fastapi');
    // The catalogue records the search once the typing pauses.
    await page.waitForResponse(r => r.url().includes('q=fastapi') && r.url().includes('log_search=true'));

    const staff = await browser.newPage();
    await login(staff, 'staff@opphub.kh');
    await staff.goto('/staff?tab=analytics');
    await expect(staff.getByText('“fastapi”')).toBeVisible({ timeout: 15_000 });
    await staff.close();
  });
});

// UI-20: lazy loading. 10 cards first, then 10 more each time the bottom of the grid scrolls into view.
// Runs last: it adds listings (25 in total = three pages), then removes them.
test.describe('pagination', () => {
  test('loads 10 cards at a time as the visitor scrolls', async ({ page, request }) => {
    const token = (await (await request.post(`${API}/auth/login`, {
      form: { username: 'admin@opphub.kh', password: 'password123' },
    })).json()).access_token;
    const auth = { Authorization: `Bearer ${token}` };
    const seeded = (await (await request.get(`${API}/opportunities`)).json()).total;
    const total = 25;
    const created: number[] = [];
    try {
      for (let i = 0; i < total - seeded; i++) {
        const res = await request.post(`${API}/opportunities`, {
          headers: auth, // admin posts go live at once
          data: { title: `Paging Test Listing ${i}`, organization: 'E2E', category: 'job', location_type: 'local', description: 'x' },
        });
        created.push((await res.json()).id);
      }
      const cards = page.locator('#work-catalog article.group');
      const showing = page.getByText(/Showing/).first();
      const pageSizes = new Set<string>();
      page.on('request', r => {
        const url = new URL(r.url());
        if (url.pathname.endsWith('/opportunities') && url.searchParams.has('page_size')) pageSizes.add(url.searchParams.get('page_size')!);
      });

      await page.goto('/opportunities');
      await expect(showing).toContainText(`Showing 10 of ${total} listings`);
      await expect(cards).toHaveCount(10);
      await expect(page.getByRole('button', { name: /Load \d+ more/ })).toHaveCount(0); // no button: scrolling loads

      await cards.last().scrollIntoViewIfNeeded();
      await expect(showing).toContainText(`Showing 20 of ${total} listings`);
      await cards.last().scrollIntoViewIfNeeded();
      await expect(showing).toContainText(`Showing ${total} listings`);
      await expect(cards).toHaveCount(total);
      // The oldest demo listing is only on the last page, and is now visible.
      await expect(page.getByText('Senior Full-Stack Developer (FastAPI & Next.js)').first()).toBeVisible();
      expect(Array.from(pageSizes)).toEqual(['10']);
    } finally {
      for (const id of created) await request.delete(`${API}/opportunities/${id}`, { headers: auth });
    }
  });
});
