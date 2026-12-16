// Mobile check (T68 / PB-20). Visits every main page as each role, in English and Khmer,
// on the projects in playwright.mobile.config.ts, and records the usual phone bugs:
//   - the page scrolls sideways (something is wider than the screen)
//   - buttons and links smaller than 24 x 24 px (WCAG 2.2 target size minimum)
//   - form fields with text under 16 px (iOS Safari zooms in when you tap them)
//   - JavaScript errors in the console
// Findings go to test-results/mobile-audit/audit/<device>.jsonl (one line per page) and screenshots to
// test-results/mobile-audit/shots/. The test fails only when a page does not load; the findings
// are a report for the team to triage, not a gate.
//
// Run:  npx playwright test -c playwright.mobile.config.ts
import { test, type Page, type TestInfo } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

const API = 'http://127.0.0.1:8010/api/v1';
// Not inside the config's outputDir: Playwright empties that folder at the start of every run.
const OUT = path.join(__dirname, '../../test-results/mobile-audit');

type Finding = {
  device: string;
  lang: string;
  role: string;
  page: string;
  overflowPx: number;
  wideElements: string[];
  smallTargets: { count: number; examples: string[] };
  smallInputs: string[];
  errors: string[];
  shot: string;
};

const findings: Finding[] = []; // this run, in memory

async function login(page: Page, email: string) {
  await page.goto('/login');
  await page.locator('#signin-email').fill(email);
  await page.locator('#signin-password').fill('password123');
  await page.locator('form').filter({ has: page.locator('#signin-email') })
    .locator('button[type="submit"]').click();
  await page.waitForURL(url => !url.pathname.startsWith('/login'), { timeout: 20_000 });
}

/** Runs in the page: measures what a phone user would hit. */
function measure() {
  const vw = document.documentElement.clientWidth;
  const describe = (el: Element) => {
    const h = el as HTMLElement;
    const label = (h.getAttribute('aria-label') || h.getAttribute('title') || h.innerText || h.getAttribute('placeholder') || '')
      .replace(/\s+/g, ' ').trim().slice(0, 40);
    const cls = (typeof h.className === 'string' ? h.className : '').split(' ').filter(Boolean).slice(0, 4).join('.');
    return `<${el.tagName.toLowerCase()}${cls ? '.' + cls : ''}>${label ? ' "' + label + '"' : ''}`;
  };
  const visible = (el: Element) => {
    const r = el.getBoundingClientRect();
    const s = getComputedStyle(el);
    return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none' && Number(s.opacity) > 0;
  };
  // An element inside a sideways-scrolling or clipping box does not make the page scroll.
  const clipped = (el: Element) => {
    for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
      const o = getComputedStyle(p).overflowX;
      if (o === 'auto' || o === 'scroll' || o === 'hidden' || o === 'clip') return true;
    }
    return false;
  };

  const overflowPx = Math.max(0, document.documentElement.scrollWidth - vw);
  const wide: string[] = [];
  if (overflowPx > 0) {
    for (const el of Array.from(document.body.querySelectorAll('*'))) {
      const r = el.getBoundingClientRect();
      if ((r.right > vw + 1 || r.left < -1) && r.width > 0 && visible(el) && !clipped(el)) {
        // keep the outermost offenders only
        if (!el.parentElement || el.parentElement.getBoundingClientRect().right <= vw + 1) {
          wide.push(`${describe(el)} right=${Math.round(r.right)}px`);
        }
      }
      if (wide.length >= 6) break;
    }
  }

  const small: string[] = [];
  const targets = document.querySelectorAll('a[href], button, input:not([type=hidden]), select, textarea, [role=button], [role=tab]');
  for (const el of Array.from(targets)) {
    if (!visible(el)) continue;
    // links inside running text are exempt from the target-size rule
    if (el.tagName === 'A' && el.closest('p, li') && !el.querySelector('svg')) continue;
    const r = el.getBoundingClientRect();
    if (r.width < 24 || r.height < 24) small.push(`${describe(el)} ${Math.round(r.width)}x${Math.round(r.height)}`);
  }

  const smallInputs: string[] = [];
  for (const el of Array.from(document.querySelectorAll('input:not([type=hidden]):not([type=checkbox]):not([type=radio]):not([type=range]), select, textarea'))) {
    if (!visible(el)) continue;
    const fs = parseFloat(getComputedStyle(el).fontSize);
    if (fs < 16) smallInputs.push(`${describe(el)} ${fs}px`);
  }

  return {
    overflowPx,
    wideElements: wide,
    smallTargets: { count: small.length, examples: small.slice(0, 8) },
    smallInputs: smallInputs.slice(0, 8),
  };
}

async function audit(page: Page, info: TestInfo, role: string, lang: string, name: string, errors: string[]) {
  await page.waitForLoadState('networkidle').catch(() => {});
  await page.waitForTimeout(800); // let entrance animations settle
  const m = await page.evaluate(measure);
  const shotName = `${info.project.name}__${lang}__${role}__${name.replace(/[^a-z0-9]+/gi, '-')}.png`;
  fs.mkdirSync(path.join(OUT, 'shots'), { recursive: true });
  await page.screenshot({ path: path.join(OUT, 'shots', shotName), fullPage: true }).catch(() => {});
  const finding = { device: info.project.name, lang, role, page: name, ...m, errors: [...new Set(errors)], shot: shotName };
  findings.push(finding);
  // One line per page, written straight away, so a crashed worker loses nothing.
  fs.mkdirSync(path.join(OUT, 'audit'), { recursive: true });
  fs.appendFileSync(path.join(OUT, 'audit', `${info.project.name}.jsonl`), JSON.stringify(finding) + '\n');
  errors.length = 0;
}

function trackErrors(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(`pageerror: ${e.message.slice(0, 200)}`));
  page.on('console', msg => {
    if (msg.type() === 'error') errors.push(`console: ${msg.text().slice(0, 200)}`);
  });
  return errors;
}

let opportunityId = 1;

test.beforeAll(async ({ request }) => {
  const res = await request.get(`${API}/opportunities/?limit=1`);
  if (res.ok()) {
    const body = await res.json();
    const first = Array.isArray(body) ? body[0] : (body.items ?? body.results ?? [])[0];
    if (first?.id) opportunityId = first.id;
  }
});


for (const lang of ['en', 'km'] as const) {
  test.describe(`${lang}`, () => {
    test.beforeEach(async ({ page }) => {
      await page.addInitScript(l => localStorage.setItem('opphub_language', l), lang);
    });

    test('visitor pages', async ({ page }, info) => {
      const errors = trackErrors(page);
      await page.goto('/');
      await audit(page, info, 'visitor', lang, 'home', errors);

      const toggle = page.getByRole('button', { name: /navigation menu|ម៉ឺនុយ/ });
      if (await toggle.isVisible()) {
        await toggle.click();
        await audit(page, info, 'visitor', lang, 'home-menu-open', errors);
        await toggle.click();
      }

      const firstCard = page.locator('#work-catalog').locator('div.group').first();
      if (await firstCard.isVisible().catch(() => false)) {
        await firstCard.scrollIntoViewIfNeeded();
        await firstCard.click({ position: { x: 20, y: 20 } });
        await page.waitForTimeout(600);
        await audit(page, info, 'visitor', lang, 'home-card-opened', errors);
        await page.keyboard.press('Escape');
      }

      for (const [name, url] of [
        ['login', '/login'],
        ['signin', '/signin'],
        ['opportunity-detail', `/opportunities/${opportunityId}`],
        ['curated', '/curated'],
      ] as const) {
        await page.goto(url);
        await audit(page, info, 'visitor', lang, name, errors);
      }
    });

    test('student pages', async ({ page }, info) => {
      const errors = trackErrors(page);
      await login(page, 'student@opphub.kh');
      for (const [name, url] of [
        ['home', '/'],
        ['applications', '/applications'],
        ['profile', '/profile'],
        ['curated', '/curated'],
        ['opportunity-detail', `/opportunities/${opportunityId}`],
      ] as const) {
        await page.goto(url);
        await audit(page, info, 'student', lang, name, errors);
      }
    });

    // Dashboards: open each section. Labels are matched loosely so Khmer text still finds them
    // where a section has no English text; a section that can't be found is skipped.
    const sections: Record<'teacher' | 'staff', [string, RegExp][]> = {
      teacher: [['collections', /Curated Lists|បញ្ជី/], ['events', /Academic Events|ព្រឹត្តិការណ៍/]],
      staff: [['postings', /Verified Postings|ការប្រកាស/]],
    };
    for (const [role, url] of [['teacher', '/teacher'], ['staff', '/staff']] as const) {
      test(`${role} pages`, async ({ page }, info) => {
        const errors = trackErrors(page);
        await login(page, `${role}@opphub.kh`);
        await page.goto(url);
        await audit(page, info, role, lang, role, errors);
        for (const [name, label] of sections[role]) {
          const tab = page.getByRole('button', { name: label }).first();
          if (!(await tab.isVisible().catch(() => false))) continue;
          await tab.click();
          await audit(page, info, role, lang, `${role}-${name}`, errors);
        }
      });
    }

    test('admin pages', async ({ page }, info) => {
      const errors = trackErrors(page);
      await login(page, 'admin@opphub.kh');
      await page.goto('/admin');
      await audit(page, info, 'admin', lang, 'admin-overview', errors);
      const opener = page.getByRole('button', { name: 'Open menu' });
      if (await opener.isVisible()) {
        await opener.click();
        await audit(page, info, 'admin', lang, 'admin-menu-open', errors);
        await page.keyboard.press('Escape');
      }
      for (const [name, label] of [
        ['data', 'Centralized Data'],
        ['sources', 'Sources & Retrieval'],
        ['users', 'User Roles & RBAC'],
        ['analytics', 'Search Analytics'],
        ['logs', 'Ingestion Logs'],
      ] as const) {
        const item = page.getByRole('button', { name: label }).first();
        // The drawer may still be open (Escape does not close it); open it only if it is shut.
        if (!(await item.isVisible().catch(() => false)) && (await opener.isVisible())) await opener.click({ force: true });
        if (!(await item.isVisible().catch(() => false))) continue;
        await item.click();
        await audit(page, info, 'admin', lang, `admin-${name}`, errors);
      }
    });
  });
}
