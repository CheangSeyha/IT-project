# T68: Mobile test report and bug list (Android and iOS)

Tested 16 Dec 2026 by Luy Lyhor (QA) · Story PB-20 (Mobile and accessibility) · Branch `docs/sprint-6-planning`

## Summary

**The site works on phones.** Every main page loads and signs in correctly on both an iPhone and an Android phone, in English and Khmer. No page scrolls sideways at phone width, and no page shows a JavaScript error.

**What needs fixing is small things for fingers.** Some buttons are too small to tap reliably, and most text boxes use a font under 16 px, so an iPhone zooms in every time you tap one. The bug list below has 8 items: 3 Medium and 5 Low. None blocks the demo. Fixing B1 to B3 gives the biggest improvement for the least work.

## What was tested

| | iPhone | Android |
| --- | --- | --- |
| Device profile | iPhone 13 (390 × 844, touch) | Pixel 7 (412 × 915, touch) |
| Browser engine | WebKit (the engine of Safari, and of every browser on iPhone) | Chromium (the engine of Chrome) |
| Languages | English, Khmer | English, Khmer |

**Roles and pages:** visitor (home, mobile menu, listing card, login, sign-up, listing detail, curated lists), student (home, applications, profile, curated, listing detail), teacher (cards, curated lists, events), staff (analytics, postings), admin (overview, menu, data, sources, users, analytics, logs). That is 24 screens × 2 languages × 2 phones = 96 checks, all run on a production build.

**Checked automatically on every screen:**

1. Does the page scroll sideways (something wider than the screen)?
2. Are buttons and links at least 24 × 24 px? This is the WCAG 2.2 minimum; 44 px is the comfortable size Apple recommends.
3. Do text boxes use at least 16 px text? Below that, iPhone Safari zooms in when you tap the box.
4. Any JavaScript errors in the console?

**How to rerun it** (from `frontend/`, takes about 5 minutes):

```bash
npx playwright install chromium webkit
CI=1 npx playwright test -c playwright.mobile.config.ts
```

Findings go to `test-results/mobile-audit/audit/*.jsonl` and screenshots of every screen to `test-results/mobile-audit/shots/`. The test code is [tests/mobile/mobile-audit.spec.ts](../../frontend/tests/mobile/mobile-audit.spec.ts).

> **Limit:** these are emulated phones, not real ones. They reliably catch layout and size problems, but not real Safari quirks, slow mobile networks, the on-screen keyboard covering fields, or how the site feels to use. Do the real-phone pass below before the demo.

## Results by check

| Check | iPhone | Android |
| --- | --- | --- |
| Every page loads, sign-in works for all 5 roles | Pass | Pass |
| No sideways scrolling | Pass (all 48 screens) | Pass (all 48 screens) |
| No JavaScript errors | Pass (see note below) | Pass |
| Tap targets ≥ 24 px | Fail: B2 to B6 | Fail: B2 to B6 |
| Text boxes ≥ 16 px (no zoom on tap) | Fail: B1 | Not an issue on Android (no auto-zoom) |
| Khmer text fits, no overflow | Pass | Pass |
| Admin console in Khmer | Fail: B8 | Fail: B8 |

## Bug list

Severity: **High** = breaks a task, fix before the demo. **Medium** = annoying on every visit, fix this sprint. **Low** = polish.

| ID | Severity | Where | Problem | Fix | Suggested owner |
| --- | --- | --- | --- | --- | --- |
| B1 | Medium | Login and sign-up (email, password), home search, profile fields, search boxes and dropdowns in teacher, staff and admin | Text boxes use 13.6 px text (15.3 px on home search). **On iPhone the page zooms in every time you tap one** and does not zoom back out. | One global rule in `globals.css`: `@media (max-width: 640px) { input, select, textarea { font-size: 16px; } }` | Frontend |
| B2 | Medium | Home, hero carousel ([HeroSection.tsx:493](../../frontend/src/components/HeroSection.tsx#L493)) | The 3 "Show Jobs / Scholarships / Bootcamps" bars are buttons only **6 px tall**, so almost impossible to tap. | Keep the 6 px bar for the look, but give the button `py-3` and draw the bar in an inner `<span>`. | Frontend |
| B3 | Medium | Student profile, skills ([profile/page.tsx:267](../../frontend/src/app/profile/page.tsx#L267)) | The "×" to remove a skill is **13 × 13 px**, and it has **no label**, so a screen reader says only "button". | Add `p-1.5 -m-1` and `aria-label={t('Remove ' + skill, …)}`. | Frontend |
| B4 | Low | Login and sign-up ([login/page.tsx:535](../../frontend/src/app/login/page.tsx#L535), [:723](../../frontend/src/app/login/page.tsx#L723)) | The eye button to show the password is 17 × 17 px. | Add `p-2` (and adjust `right-3` to `right-1`). | Frontend |
| B5 | Low | Login "Remember me" ([login/page.tsx:548](../../frontend/src/app/login/page.tsx#L548)); home filter "High profile match only" ([FilterSidebar.tsx:204](../../frontend/src/components/FilterSidebar.tsx#L204)) | Checkboxes are 15 to 17 px. | Wrap each in a `<label>` with padding so the whole row is tappable. | Frontend |
| B6 | Low | "Need an account? Register" (login), "Browse catalog" (applications), "Manage All →" (admin), footer links, source URLs (admin sources) | Text links and buttons are 20 to 21 px tall. Usable, but easy to miss-tap when stacked, as in the footer. | Add `py-1` (or `inline-block py-1`). | Frontend |
| B7 | Low | Admin console, mobile menu ([admin/page.tsx:462](../../frontend/src/app/admin/page.tsx#L462)) | The slide-out menu does not close with the Escape key, and its close "×" button has no label. | Add a `keydown` listener for Escape while open, and `aria-label="Close menu"`. | Frontend |
| B8 | Low | Admin console, all sections ([admin/page.tsx](../../frontend/src/app/admin/page.tsx)) | With Khmer selected, the admin console stays in English: menu, headings, filters. It is the only page without `t()` translations. | Use `useLanguage()` and `t()` like the other pages. Admin is internal, so this can wait until after the demo. | Frontend |

### Checked and not a bug

- **iPhone sign-in "failing" in the first test runs.** Caused by the development server (`next dev`): its hot-reload connection breaks in WebKit and forces a page reload. Against a production build, sign-in works on iPhone. Test the demo on a production build, never on `npm run dev`.
- **"Due to access control checks" errors on iPhone (5 screens).** The API answers every request and CORS preflight correctly, with no redirects (checked with curl). The errors appear only right after a sign-in redirect or page change, when the test moved on while requests were still loading. Safari reports a cancelled cross-site request this way. The pages themselves loaded their data.
- **React warning "Extra attributes from the server: style" on iPhone.** Appears only with the development server; not seen in the production build.

## Real-phone checklist (10 minutes per phone)

Do this on **one Android phone (Chrome)** and **one iPhone (Safari)** on the deployed site. The laptop's local address also works if the phone is on the same Wi-Fi. Write any new problem into the bug list as B10, B11 and so on.

- [ ] Open the home page on mobile data (not Wi-Fi). Does it load in under 5 seconds?
- [ ] Open the ☰ menu, switch to Khmer, switch back. Is Khmer text readable and not cut off?
- [ ] Search for "scholarship" and use 2 filters. Does the keyboard cover the search box or the results?
- [ ] Open a listing, then go back. Do you return to the same place in the list?
- [ ] Register a new student account. Does the keyboard hide the submit button?
- [ ] Sign in as `student@opphub.kh`. Bookmark a listing, then move it in the application tracker.
- [ ] Edit your profile: add and remove a skill (B3).
- [ ] Turn the phone sideways on the home page and a listing. Does anything break?
- [ ] iPhone only: tap the email field on login. Does the page zoom in (B1)?
- [ ] Sign in as admin and open each section from the menu.

## Next steps

1. Frontend fixes B1 to B3 this sprint (about 1 hour together), then reruns the mobile test.
2. QA does the real-phone checklist on the deployed site once PB-14 (deployment) is done.
3. B4 to B8 go to the backlog under PB-20. B8 can wait until after the demo.
