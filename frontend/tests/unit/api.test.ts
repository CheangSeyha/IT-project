// Unit tests for src/services/api.ts — `fetch` is mocked, no backend needed.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import * as api from '@/services/api';
import { emptyFilters, jsonResponse, makeOpportunity, student } from '../fixtures';

const BASE = 'http://localhost:8000/api/v1';
let fetchMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
  fetchMock = vi.fn(async () => jsonResponse({ items: [], total: 0 }));
  vi.stubGlobal('fetch', fetchMock);
});

const lastCall = () => {
  const [url, init = {}] = fetchMock.mock.calls.at(-1) as [string, RequestInit?];
  return { url: new URL(url), init, headers: (init.headers || {}) as Record<string, string> };
};

// ---------- session helpers ----------
describe('session storage', () => {
  it('saves, reads and clears the session', () => {
    expect(api.getStoredToken()).toBeNull();
    expect(api.getStoredUser()).toBeNull();
    api.saveAuthSession('tok', student);
    expect(api.getStoredToken()).toBe('tok');
    expect(api.getStoredUser()).toEqual(student);
    api.logoutUser();
    expect(api.getStoredToken()).toBeNull();
    expect(api.getStoredUser()).toBeNull();
  });

  it('returns null for a corrupted stored user', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    localStorage.setItem('opphub_user', '{not json');
    expect(api.getStoredUser()).toBeNull();
  });
});

// ---------- auth header ----------
describe('Authorization header', () => {
  it('is sent when logged in', async () => {
    api.saveAuthSession('abc', student);
    await api.fetchOpportunities();
    expect(lastCall().headers.Authorization).toBe('Bearer abc');
  });

  it('is not sent when logged out', async () => {
    await api.fetchOpportunities();
    expect(lastCall().headers.Authorization).toBeUndefined();
  });
});

// ---------- opportunities ----------
describe('fetchOpportunities', () => {
  it('sends only the page for the default filters', async () => {
    await api.fetchOpportunities(emptyFilters());
    expect(lastCall().url.search).toBe('?page=1&page_size=100');
  });

  it('maps every supported filter to the right query param', async () => {
    await api.fetchOpportunities(emptyFilters({
      searchQuery: 'python', category: 'job', locationType: 'local', provinceCity: 'Phnom Penh',
      country: 'Japan', workFormat: 'remote', visaSponsorshipOnly: true, verifiedOnly: true, closingSoonOnly: true,
    }));
    expect(Object.fromEntries(lastCall().url.searchParams)).toEqual({
      page: '1', page_size: '100', q: 'python', category: 'job', location_type: 'local', province_city: 'Phnom Penh', country: 'Japan',
      work_format: 'remote', visa_sponsorship: 'true', is_verified: 'true', closing_soon: 'true',
    });
  });

  it('sends the sort order, but not the default one (UI-19)', async () => {
    await api.fetchOpportunities(emptyFilters({ sort: 'title_desc' }));
    expect(lastCall().url.searchParams.get('sort')).toBe('title_desc');
    await api.fetchOpportunities(emptyFilters({ sort: 'newest' }));
    expect(lastCall().url.searchParams.has('sort')).toBe(false);
    await api.fetchCategoryCounts(emptyFilters({ sort: 'deadline' }));
    expect(lastCall().url.searchParams.has('sort')).toBe(false); // counts don't depend on the order
  });

  it('returns items and total', async () => {
    const opp = makeOpportunity();
    fetchMock.mockResolvedValueOnce(jsonResponse({ items: [opp], total: 13 }));
    expect(await api.fetchOpportunities()).toEqual({ items: [opp], total: 13 });
  });

  it('throws when the server fails', async () => {
    fetchMock.mockResolvedValueOnce(new Response('', { status: 500, statusText: 'Server Error' }));
    await expect(api.fetchOpportunities()).rejects.toThrow('Failed to fetch opportunities');
  });

  it('FE-01 fixed: requests a page size so more than 10 listings can be shown', async () => {
    await api.fetchOpportunities(emptyFilters());
    expect(lastCall().url.searchParams.get('page_size')).toBe('100');
  });

  it('FE-02 fixed: field of study filter is sent', async () => {
    await api.fetchOpportunities(emptyFilters({ fieldOfStudy: 'Information Technology' }));
    expect(lastCall().url.searchParams.has('field_of_study')).toBe(true);
  });

  it('fetchOpportunityById returns null on 404', async () => {
    fetchMock.mockResolvedValueOnce(new Response('', { status: 404 }));
    expect(await api.fetchOpportunityById(999)).toBeNull();
    expect(lastCall().url.pathname).toBe('/api/v1/opportunities/999');
  });

  it('createOpportunity POSTs JSON and surfaces the server error message', async () => {
    api.saveAuthSession('t', student);
    fetchMock.mockResolvedValueOnce(jsonResponse({ detail: 'You do not have permission' }, 403));
    await expect(api.createOpportunity({ title: 'X' })).rejects.toThrow('You do not have permission');
    const { init, headers } = lastCall();
    expect(init.method).toBe('POST');
    expect(headers['Content-Type']).toBe('application/json');
    expect(JSON.parse(init.body as string)).toEqual({ title: 'X' });
  });

  it('updateOpportunity / deleteOpportunity use PUT / DELETE on the item URL', async () => {
    fetchMock.mockResolvedValue(jsonResponse(makeOpportunity()));
    await api.updateOpportunity(4, { title: 'New' });
    expect([lastCall().init.method, lastCall().url.pathname]).toEqual(['PUT', '/api/v1/opportunities/4']);
    await api.deleteOpportunity(4);
    expect([lastCall().init.method, lastCall().url.pathname]).toEqual(['DELETE', '/api/v1/opportunities/4']);
  });
});

// ---------- auth ----------
describe('auth', () => {
  it('loginUser sends form data and stores the session', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ access_token: 'tok', token_type: 'bearer', user: student }));
    const res = await api.loginUser('student@opphub.kh', 'password123');
    const { url, init, headers } = lastCall();
    expect(url.toString()).toBe(`${BASE}/auth/login`);
    expect(headers['Content-Type']).toBe('application/x-www-form-urlencoded');
    expect(init.body).toBe('username=student%40opphub.kh&password=password123');
    expect(res.user).toEqual(student);
    expect(api.getStoredToken()).toBe('tok');
  });

  it('loginUser throws the server message and stores nothing on 401', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ detail: 'Incorrect email or password' }, 401));
    await expect(api.loginUser('a@b.c', 'bad')).rejects.toThrow('Incorrect email or password');
    expect(api.getStoredToken()).toBeNull();
  });

  it('registerUser throws "Email already registered"', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ detail: 'Email already registered' }, 400));
    await expect(api.registerUser({ email: 'a@b.c', password: 'x', full_name: 'A', role: 'student' }))
      .rejects.toThrow('Email already registered');
  });

  it('updateUserProfile refreshes the stored user', async () => {
    api.saveAuthSession('tok', student);
    fetchMock.mockResolvedValueOnce(jsonResponse({ ...student, skills: 'Go' }));
    await api.updateUserProfile({ skills: 'Go' });
    expect(api.getStoredUser()?.skills).toBe('Go');
    expect(api.getStoredToken()).toBe('tok');
  });

  it('fetchAdminUsers skips role=all and sends the search query', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse([]));
    await api.fetchAdminUsers('all', 'sokha');
    expect(lastCall().url.search).toBe('?q=sokha');
  });

  it('updateUserRole PUTs the new role', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ ...student, role: 'teacher' }));
    await api.updateUserRole(1, 'teacher');
    expect(lastCall().url.pathname).toBe('/api/v1/auth/users/1/role');
    expect(JSON.parse(lastCall().init.body as string)).toEqual({ role: 'teacher' });
  });

  it('fetchRoleRequests asks only for pending users', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse([]));
    await api.fetchRoleRequests();
    expect(lastCall().url.pathname).toBe('/api/v1/auth/users');
    expect(lastCall().url.searchParams.get('pending')).toBe('true');
  });

  // RQ-15
  it('decideRoleRequest POSTs the decision and throws the server detail', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ ...student, requested_role: null }));
    await api.decideRoleRequest(5, 'decline');
    expect(lastCall().url.pathname).toBe('/api/v1/auth/users/5/role-request');
    expect(lastCall().init.method).toBe('POST');
    expect(JSON.parse(lastCall().init.body as string)).toEqual({ decision: 'decline' });

    fetchMock.mockResolvedValueOnce(jsonResponse({ detail: 'This user has not verified their email yet' }, 400));
    await expect(api.decideRoleRequest(5, 'approve')).rejects.toThrow('This user has not verified their email yet');
  });
});

// ---------- post review (PR-17) ----------
describe('post review', () => {
  it('fetchPostReviewQueue GETs the pending posts', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse([]));
    await api.fetchPostReviewQueue();
    expect(lastCall().url.pathname).toBe('/api/v1/opportunities/pending');
  });

  it('reviewPosting POSTs the decision and reason, and throws the server detail', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(makeOpportunity({ id: 3 })));
    await api.reviewPosting(3, 'reject', 'Wrong date');
    expect(lastCall().url.pathname).toBe('/api/v1/opportunities/3/review');
    expect(lastCall().init.method).toBe('POST');
    expect(JSON.parse(lastCall().init.body as string)).toEqual({ decision: 'reject', note: 'Wrong date' });

    fetchMock.mockResolvedValueOnce(jsonResponse(makeOpportunity({ id: 3 })));
    await api.reviewPosting(3, 'approve');
    expect(JSON.parse(lastCall().init.body as string)).toEqual({ decision: 'approve' });

    fetchMock.mockResolvedValueOnce(jsonResponse({ detail: 'This post is not waiting for review' }, 409));
    await expect(api.reviewPosting(3, 'approve')).rejects.toThrow('This post is not waiting for review');
  });
});

// ---------- bookmarks ----------
describe('bookmarks', () => {
  it('toggleBookmarkApi returns the new bookmarked state', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ bookmarked: true }));
    expect(await api.toggleBookmarkApi(2)).toBe(true);
    fetchMock.mockResolvedValueOnce(jsonResponse({ bookmarked: false }));
    expect(await api.toggleBookmarkApi(2)).toBe(false);
  });

  it('list endpoints return [] when the server fails', async () => {
    fetchMock.mockResolvedValue(new Response('', { status: 500 }));
    expect(await api.fetchNotifications()).toEqual([]);
    expect(await api.fetchScraperSources()).toEqual([]);
    expect(await api.fetchScraperLogs()).toEqual([]);
  });

});

// ---------- scrapers ----------
describe('scrapers', () => {
  it('triggerScraperSource POSTs to /run and returns the log', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ id: 5, source_name: 'CamHR', new_items: 2 }));
    const log = await api.triggerScraperSource(1);
    expect(lastCall().url.pathname).toBe('/api/v1/scrapers/sources/1/run');
    expect(log.new_items).toBe(2);
  });

  it('createScraperSource throws on 403', async () => {
    fetchMock.mockResolvedValueOnce(new Response('', { status: 403 }));
    await expect(api.createScraperSource({ name: 'n', target_url: 'u', category: 'job' })).rejects.toThrow();
  });
});

// ---------- Sprint 1: my postings ----------
describe('fetchMyOpportunities', () => {
  it('GETs /opportunities/mine with the auth token', async () => {
    api.saveAuthSession('tok', student);
    fetchMock.mockResolvedValueOnce(jsonResponse([makeOpportunity({ created_by: 2 })]));
    const items = await api.fetchMyOpportunities();
    const { url, headers } = lastCall();
    expect(url.pathname).toBe('/api/v1/opportunities/mine');
    expect(headers.Authorization).toBe('Bearer tok');
    expect(items[0].created_by).toBe(2);
  });

  it('throws the server reason so the error state can show it', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ detail: 'Authentication required' }, 401));
    await expect(api.fetchMyOpportunities()).rejects.toThrow('Authentication required');
  });
});

describe('deleteOpportunity error message', () => {
  it('passes the 403 reason through', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ detail: 'You can only change listings you posted' }, 403));
    await expect(api.deleteOpportunity(5)).rejects.toThrow('You can only change listings you posted');
    expect(lastCall().url.pathname).toBe('/api/v1/opportunities/5');
  });
});

// ---------- Sprint 2: session + redirects ----------
describe('safeNextPath', () => {
  it.each([
    ['/staff', '/staff'],
    ['/opportunities/3?tab=x', '/opportunities/3?tab=x'],
    [null, '/'],
    ['', '/'],
    ['https://evil.example', '/'],
    ['//evil.example', '/'],
    ['/\\evil.example', '/'],
    ['javascript:alert(1)', '/'],
  ])('%s -> %s', (input, expected) => {
    expect(api.safeNextPath(input as string | null)).toBe(expected);
  });
});

describe('fetchCurrentUser', () => {
  it('returns null without calling the server when there is no token', async () => {
    expect(await api.fetchCurrentUser()).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('returns the fresh user from /auth/me', async () => {
    api.saveAuthSession('tok', student);
    fetchMock.mockResolvedValueOnce(jsonResponse({ ...student, role: 'staff' }));
    expect((await api.fetchCurrentUser())?.role).toBe('staff');
    expect(lastCall().url.pathname).toBe('/api/v1/auth/me');
    expect(lastCall().headers.Authorization).toBe('Bearer tok');
  });

  it('returns null for an expired token (401)', async () => {
    api.saveAuthSession('tok', student);
    fetchMock.mockResolvedValueOnce(jsonResponse({ detail: 'Authentication required' }, 401));
    expect(await api.fetchCurrentUser()).toBeNull();
  });

  it('throws on server errors so nobody is logged out by an outage', async () => {
    api.saveAuthSession('tok', student);
    fetchMock.mockResolvedValueOnce(jsonResponse({}, 500));
    await expect(api.fetchCurrentUser()).rejects.toThrow();
  });
});

describe('registerUser validation errors', () => {
  it('turns a 422 field-error list into a readable message', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({
      detail: [{ loc: ['body', 'password'], msg: 'String should have at least 8 characters', type: 'string_too_short' }],
    }, 422));
    await expect(api.registerUser({ email: 'a@b.c', password: 'short', full_name: 'A', role: 'student' }))
      .rejects.toThrow('String should have at least 8 characters');
  });
});

// ---------- Sprint 3: match filters ----------
describe('fetchOpportunities match filters', () => {
  it('sends min_match for "High profile match" and education_level', async () => {
    await api.fetchOpportunities(emptyFilters({ highMatchOnly: true, educationLevel: 'Postgraduate' }));
    const { url } = lastCall();
    expect(url.searchParams.get('min_match')).toBe(String(api.HIGH_MATCH_THRESHOLD));
    expect(url.searchParams.get('education_level')).toBe('Postgraduate');
  });

  it('sends neither by default', async () => {
    await api.fetchOpportunities(emptyFilters());
    const { url } = lastCall();
    expect(url.searchParams.has('min_match')).toBe(false);
    expect(url.searchParams.has('education_level')).toBe(false);
  });
});

// ---------- Sprint 4: pagination, counts, analytics events ----------
describe('pagination', () => {
  it('asks for a given page and size, and logs the search only when asked', async () => {
    await api.fetchOpportunities(emptyFilters({ searchQuery: ' python ' }), { page: 3, pageSize: 24, logSearch: true });
    const { url } = lastCall();
    expect(Object.fromEntries(url.searchParams)).toEqual({ q: 'python', page: '3', page_size: '24', log_search: 'true' });
  });

  it('never asks for more than the API allows', async () => {
    await api.fetchOpportunities(emptyFilters(), { pageSize: 500 });
    expect(lastCall().url.searchParams.get('page_size')).toBe('100');
  });

  it('fetchAllOpportunities follows every page', async () => {
    const page = (n: number, from: number) => Array.from({ length: n }, (_, i) => makeOpportunity({ id: from + i }));
    fetchMock
      .mockResolvedValueOnce(jsonResponse({ items: page(100, 1), total: 230 }))
      .mockResolvedValueOnce(jsonResponse({ items: page(100, 101), total: 230 }))
      .mockResolvedValueOnce(jsonResponse({ items: page(30, 201), total: 230 }));
    const all = await api.fetchAllOpportunities();
    expect(all.total).toBe(230);
    expect(new Set(all.items.map(o => o.id)).size).toBe(230);
    expect(fetchMock.mock.calls.map(([u]) => new URL(u as string).searchParams.get('page'))).toEqual(['1', '2', '3']);
  });

  it('fetchAllOpportunities makes one request when everything fits', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ items: [makeOpportunity()], total: 1 }));
    await api.fetchAllOpportunities();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe('fetchCategoryCounts', () => {
  it('sends the same filters as the list, except the category', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ all: 3, job: 3 }));
    await api.fetchCategoryCounts(emptyFilters({ category: 'job', locationType: 'local', highMatchOnly: true }));
    const { url } = lastCall();
    expect(url.pathname).toBe('/api/v1/opportunities/counts');
    expect(url.searchParams.has('category')).toBe(false);
    expect(url.searchParams.get('location_type')).toBe('local');
    expect(url.searchParams.get('min_match')).toBe(String(api.HIGH_MATCH_THRESHOLD));
  });
});

describe('recordOpportunityView', () => {
  it('POSTs to the view endpoint', () => {
    api.recordOpportunityView(7);
    const { url, init } = lastCall();
    expect(url.pathname).toBe('/api/v1/opportunities/7/view');
    expect(init.method).toBe('POST');
  });

  it('never throws, even when the network fails', async () => {
    fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    expect(() => api.recordOpportunityView(7)).not.toThrow();
    await new Promise(r => setTimeout(r, 0)); // no unhandled rejection
  });
});

describe('bookmark helpers', () => {
  it('fetchBookmarkIds returns every bookmarked id', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse([makeOpportunity({ id: 3 }), makeOpportunity({ id: 9 })]));
    expect(await api.fetchBookmarkIds()).toEqual([3, 9]);
    expect(lastCall().url.pathname).toBe('/api/v1/tracking/bookmarks');
  });
});

// ---------- Sprint 5: crawler sources ----------
describe('crawler source API', () => {
  it('updateScraperSource PUTs the changes', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ id: 4, status: 'paused' }));
    await api.updateScraperSource(4, { status: 'paused' });
    const { url, init } = lastCall();
    expect(url.pathname).toBe('/api/v1/scrapers/sources/4');
    expect(init.method).toBe('PUT');
    expect(JSON.parse(init.body as string)).toEqual({ status: 'paused' });
  });

  // SR-11 (docs/testing/scheduled-retrieval-test-plan.md)
  it('changes a source between scheduled and manual, and shows why a change is refused', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ id: 4, schedule_mode: 'scheduled', schedule_interval: 'Daily' }));
    await api.updateScraperSource(4, { schedule_mode: 'scheduled', schedule_interval: 'Daily' });
    expect(JSON.parse(lastCall().init.body as string)).toEqual({ schedule_mode: 'scheduled', schedule_interval: 'Daily' });

    fetchMock.mockResolvedValueOnce(jsonResponse({ detail: 'Choose how often to retrieve this source' }, 422));
    await expect(api.updateScraperSource(4, { schedule_mode: 'scheduled' })).rejects.toThrow('Choose how often');
  });

  it('says when a source is already being retrieved, and reads the scheduler status', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ detail: 'This source is already being retrieved. Try again in a minute.' }, 409));
    await expect(api.triggerScraperSource(4)).rejects.toThrow('already being retrieved');

    fetchMock.mockResolvedValueOnce(jsonResponse({ enabled: true, check_minutes: 10, last_check_at: null }));
    expect(await api.fetchScheduleStatus()).toEqual({ enabled: true, check_minutes: 10, last_check_at: null });
    expect(lastCall().url.pathname).toBe('/api/v1/scrapers/schedule');
    fetchMock.mockResolvedValueOnce(jsonResponse({ detail: 'nope' }, 403));
    expect(await api.fetchScheduleStatus()).toBeNull();
  });

  it('passes validation errors through', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ detail: 'Parser must be one of: auto, jsonld, rss' }, 422));
    await expect(api.createScraperSource({ name: 'x', target_url: 'https://x', category: 'job' }))
      .rejects.toThrow('Parser must be one of');
  });
});

// ---------- email verification + CV (docs/testing/student-verify-cv-test-plan.md) ----------
describe('email verification and CV', () => {
  it('no match scores until the email is verified', () => {
    const withProfile = { ...student, skills: 'Python' };
    expect(api.canGetMatchScores({ ...withProfile, email_verified: false })).toBe(false);
    expect(api.canGetMatchScores({ ...withProfile, email_verified: true })).toBe(true);
    expect(api.needsEmailVerification({ ...student, email_verified: false })).toBe(true);
    expect(api.needsEmailVerification({ ...student, email_verified: true })).toBe(false);
    expect(api.needsEmailVerification(null)).toBe(false);
  });

  it('verifyEmail posts the code and stores the verified user', async () => {
    api.saveAuthSession('tok', { ...student, email_verified: false });
    fetchMock.mockResolvedValueOnce(jsonResponse({ email_verified: true, user: { ...student, email_verified: true } }));
    const user = await api.verifyEmail('123456');
    const { url, init, headers } = lastCall();
    expect(url.pathname).toBe('/api/v1/auth/verify-email');
    expect(JSON.parse(String(init.body))).toEqual({ code: '123456' });
    expect(headers.Authorization).toBe('Bearer tok');
    expect(user.email_verified).toBe(true);
    expect(api.getStoredUser()?.email_verified).toBe(true);
  });

  it('verifyEmail surfaces the server message', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ detail: 'Incorrect code. 4 tries left.' }, 400));
    await expect(api.verifyEmail('000000')).rejects.toThrow('Incorrect code. 4 tries left.');
  });

  it('resend reports how long to wait on 429', async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ detail: 'Please wait before asking for a new code.' }),
        { status: 429, headers: { 'Retry-After': '42' } }),
    );
    await expect(api.resendVerificationCode()).rejects.toMatchObject({ retryAfter: 42 });
  });

  it('a 403 "verify your email" becomes EmailNotVerifiedError', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ detail: api.EMAIL_NOT_VERIFIED_DETAIL }, 403));
    await expect(api.toggleBookmarkApi(1)).rejects.toBeInstanceOf(api.EmailNotVerifiedError);
  });

  it('uploadCv sends multipart form data without a manual Content-Type', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ cv_filename: 'cv.pdf', suggested_skills: [], new_skills: [] }));
    await api.uploadCv(new File(['%PDF-'], 'cv.pdf', { type: 'application/pdf' }));
    const { url, init, headers } = lastCall();
    expect(url.pathname).toBe('/api/v1/auth/cv');
    expect(init.body).toBeInstanceOf(FormData);
    expect((init.body as FormData).get('file')).toBeInstanceOf(File);
    expect(headers['Content-Type']).toBeUndefined();
  });

  it('mergeSkills keeps order and ignores case duplicates', () => {
    expect(api.mergeSkills('Python, sql', ['SQL', 'Docker', 'docker'])).toBe('Python, sql, Docker');
    expect(api.mergeSkills(undefined, ['Go'])).toBe('Go');
  });
});
