// Browser-level E2E security & access-control regression tests (Playwright).
import { test, expect, type Page } from '@playwright/test';

const API = 'http://127.0.0.1:8010/api/v1';

async function signIn(page: Page, email: string, password = 'password123') {
  await page.goto('/login');
  await page.locator('#signin-email').fill(email);
  await page.locator('#signin-password').fill(password);
  await page.locator('form').filter({ has: page.locator('#signin-email') })
    .locator('button[type="submit"]').click();
  await page.waitForURL(url => !url.pathname.startsWith('/login'), { timeout: 15_000 });
}

test.describe('E2E security boundaries', () => {
  test('open redirect payloads in ?next= and ?redirect= never leave the app origin', async ({ page }) => {
    for (const url of [
      '/login?next=%2F%2Fevil.example',
      '/login?next=https%3A%2F%2Fevil.example',
      '/login?next=%2F%5Cevil.example',
      '/signin?redirect=javascript%3Aalert(1)',
    ]) {
      await page.goto(url);
      await page.locator('#signin-email').fill('student@opphub.kh');
      await page.locator('#signin-password').fill('password123');
      await page.locator('form').filter({ has: page.locator('#signin-email') })
        .locator('button[type="submit"]').click();
      await page.waitForURL(u => !u.pathname.startsWith('/login') && !u.pathname.startsWith('/signin'), { timeout: 15_000 });
      expect(new URL(page.url()).origin).toBe('http://localhost:3000');
      await page.getByTitle('Sign Out').click();
      await expect(page).toHaveURL('/');
    }
  });

  test('anonymous visitors are redirected from guarded routes and see no saved data', async ({ page }) => {
    for (const route of ['/admin', '/staff', '/teacher', '/profile']) {
      await page.goto(route);
      await expect(page).toHaveURL(/\/login\?next=/);
      expect(await page.evaluate(() => localStorage.getItem('opphub_token'))).toBeNull();
    }
    await page.goto('/saved');
    await expect(page.getByText('Sign in to see your saved opportunities')).toBeVisible();
    expect(await page.evaluate(() => localStorage.getItem('opphub_token'))).toBeNull();
  });

  test('pending staff account cannot enter /staff dashboard before admin approval', async ({ page, request }) => {
    const email = `pw-pending-staff-${Date.now()}@uni.kh`;
    const reg = await request.post(`${API}/auth/register`, {
      data: { email, password: 'Str0ngPass!', full_name: 'Pending Staff', role: 'staff' },
    });
    expect(reg.ok()).toBeTruthy();

    await signIn(page, email, 'Str0ngPass!');
    // Unverified user goes to /verify-email; bypass UI by browsing first, then try /staff directly.
    await page.getByRole('button', { name: 'Browse first' }).click();
    await page.goto('/staff');
    await expect(page).toHaveURL(/\/opportunities/, { timeout: 15_000 });
    await expect(page.getByRole('heading', { name: 'My postings' })).toHaveCount(0);
  });

  test('cross-role isolation: student, teacher, and staff cannot enter unauthorized dashboards', async ({ page }) => {
    const cases: Array<{ email: string; forbidden: string[] }> = [
      { email: 'student@opphub.kh', forbidden: ['/teacher', '/staff', '/admin'] },
      { email: 'teacher@opphub.kh', forbidden: ['/staff', '/admin'] },
      { email: 'staff@opphub.kh', forbidden: ['/teacher', '/admin'] },
    ];
    for (const { email, forbidden } of cases) {
      await signIn(page, email);
      for (const route of forbidden) {
        await page.goto(route);
        await expect(page).toHaveURL(/\/$/);
      }
      await page.getByTitle('Sign Out').click();
      await expect(page).toHaveURL('/');
    }
  });

  test('tampered localStorage role and forged JWT are rejected by SessionWatcher', async ({ page }) => {
    await signIn(page, 'student@opphub.kh');
    // Tamper stored user role to admin while holding a real student JWT.
    await page.evaluate(() => {
      const user = JSON.parse(localStorage.getItem('opphub_user') || '{}');
      user.role = 'admin';
      localStorage.setItem('opphub_user', JSON.stringify(user));
    });
    await page.goto('/admin');
    await expect(page).toHaveURL(/\/$/, { timeout: 15_000 });
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem('opphub_user') || '{}').role)).toBe('student');

    // Replace JWT with a tampered token and visit a guarded page.
    await page.evaluate(() => {
      localStorage.setItem('opphub_token', 'tampered.jwt.signature');
    });
    await page.goto('/profile');
    await expect(page).toHaveURL(/\/login\?next=%2Fprofile/, { timeout: 15_000 });
    expect(await page.evaluate(() => localStorage.getItem('opphub_token'))).toBeNull();
  });

  test('registration URL cannot select admin role and unverified user cannot upload CV', async ({ page, request }) => {
    await page.goto('/login?mode=register&role=admin');
    await expect(page.locator('input[name="signup-role"][value="admin"]')).toHaveCount(0);
    await expect(page.locator('input[name="signup-role"]:checked')).toHaveValue('student');

    const email = `pw-unverified-cv-${Date.now()}@student.kh`;
    const reg = await request.post(`${API}/auth/register`, {
      data: { email, password: 'Str0ngPass!', full_name: 'Unverified CV', role: 'student' },
    });
    expect(reg.ok()).toBeTruthy();

    await signIn(page, email, 'Str0ngPass!');
    await page.getByRole('button', { name: 'Browse first' }).click();
    await page.goto('/profile');
    await expect(page.getByText('Confirm your email first, then you can upload a CV.')).toBeVisible();
    await expect(page.locator('input[type="file"]')).toHaveCount(0);
  });

  test('pending teacher listing is hidden on /opportunities/[id] until admin approval', async ({ page, request }) => {
    const tToken = (await (await request.post(`${API}/auth/login`, {
      form: { username: 'teacher@opphub.kh', password: 'password123' },
    })).json()).access_token;
    const aToken = (await (await request.post(`${API}/auth/login`, {
      form: { username: 'admin@opphub.kh', password: 'password123' },
    })).json()).access_token;

    const title = `PW Hidden Pending ${Date.now()}`;
    const created = await request.post(`${API}/opportunities`, {
      headers: { Authorization: `Bearer ${tToken}` },
      data: {
        title,
        organization: 'Faculty Lab',
        category: 'school_work',
        location_type: 'local',
        description: 'Pending approval check',
      },
    });
    expect(created.ok()).toBeTruthy();
    const opp = await created.json();

    try {
      // Anonymous visitor cannot view unapproved listing.
      await page.goto(`/opportunities/${opp.id}`);
      await expect(page.getByText('Opportunity Listing Not Found')).toBeVisible();

      // Signed-in student cannot view unapproved listing either.
      await signIn(page, 'student@opphub.kh');
      await page.goto(`/opportunities/${opp.id}`);
      await expect(page.getByText('Opportunity Listing Not Found')).toBeVisible();

      // Admin approves -> student can now view it.
      const approved = await request.post(`${API}/opportunities/${opp.id}/review`, {
        headers: { Authorization: `Bearer ${aToken}` },
        data: { decision: 'approve' },
      });
      expect(approved.ok()).toBeTruthy();
      await page.reload();
      await expect(page.getByRole('heading', { name: title })).toBeVisible();

      // Teacher edits -> automatically re-queued to pending -> hidden from student again.
      const edited = await request.put(`${API}/opportunities/${opp.id}`, {
        headers: { Authorization: `Bearer ${tToken}` },
        data: { description: 'Edited after approval' },
      });
      expect(edited.ok()).toBeTruthy();
      await page.reload();
      await expect(page.getByText('Opportunity Listing Not Found')).toBeVisible();
    } finally {
      await request.delete(`${API}/opportunities/${opp.id}`, {
        headers: { Authorization: `Bearer ${tToken}` },
      });
    }
  });

  test('HTML/script payloads in listing fields are escaped in the catalogue and detail modal', async ({ page, request }) => {
    const loginRes = await request.post(`${API}/auth/login`, {
      form: { username: 'admin@opphub.kh', password: 'password123' },
    });
    const token = (await loginRes.json()).access_token;
    const auth = { Authorization: `Bearer ${token}` };
    const xssTitle = `XSS Probe <img src=x onerror="window.__xssFired=1"> ${Date.now()}`;
    const created = await request.post(`${API}/opportunities`, {
      headers: auth,
      data: {
        title: xssTitle,
        organization: 'Safe <script>window.__xssFired=2</script> Org',
        category: 'job',
        location_type: 'local',
        description: 'Normal description <svg onload="window.__xssFired=3">',
      },
    });
    expect(created.ok()).toBeTruthy();
    const opp = await created.json();

    try {
      await page.goto(`/opportunities/${opp.id}`);
      await expect(page.getByText(xssTitle)).toBeVisible();
      expect(await page.evaluate(() => (window as unknown as { __xssFired?: number }).__xssFired)).toBeUndefined();
    } finally {
      await request.delete(`${API}/opportunities/${opp.id}`, { headers: auth });
    }
  });
});
