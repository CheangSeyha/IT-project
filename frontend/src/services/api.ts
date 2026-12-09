import {
  Opportunity,
  ScraperSource,
  ScraperLog,
  ManualRetrieveResponse,
  FilterState,
  NotificationItem,
  CuratedCollection,
  User,
  AuthResponse,
  RegisterResult,
  CvUploadResult,
  AlertSettings,
  StaffAnalyticsData,
  UserRole,
  ApplicationStatus,
  ApplicationTrackerItem,
  OpportunityPage,
} from '@/types';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000/api/v1';

/** Same threshold as HIGH_MATCH_THRESHOLD in backend/app/services/matching.py. */
export const HIGH_MATCH_THRESHOLD = 60;

/** Match scores exist only for signed-in, email-verified students/applicants with something on their profile. */
export function canGetMatchScores(user: User | null | undefined): boolean {
  return !!user
    && (user.role === 'student' || user.role === 'public')
    && user.email_verified !== false
    && !!(user.skills?.trim() || user.field_of_study?.trim() || user.education_level?.trim());
}

/** Same text as EMAIL_NOT_VERIFIED_DETAIL in backend/app/api/v1/auth.py. */
export const EMAIL_NOT_VERIFIED_DETAIL = 'Please verify your email to use this feature';

/** A personal feature was refused because the user has not confirmed their email yet. */
export class EmailNotVerifiedError extends Error {
  constructor() {
    super(EMAIL_NOT_VERIFIED_DETAIL);
    this.name = 'EmailNotVerifiedError';
  }
}

/** The server said "too many requests"; retryAfter is in seconds. */
export class RateLimitError extends Error {
  constructor(message: string, public retryAfter: number) {
    super(message);
    this.name = 'RateLimitError';
  }
}

/** Signed in but the email is not confirmed yet (older stored users without the field count as verified). */
export function needsEmailVerification(user: User | null | undefined): boolean {
  return !!user && user.email_verified === false;
}

/** Add skills to a comma-separated list, keeping order and skipping case-insensitive duplicates. */
export function mergeSkills(current: string | null | undefined, extra: string[]): string {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const skill of [...(current ?? '').split(','), ...extra]) {
    const s = skill.trim();
    if (s && !seen.has(s.toLowerCase())) {
      seen.add(s.toLowerCase());
      out.push(s);
    }
  }
  return out.join(', ');
}

/** Throw EmailNotVerifiedError when a 403 is the "verify your email" refusal. */
async function throwIfNotVerified(res: Response): Promise<void> {
  if (res.status !== 403) return;
  const body = await res.clone().json().catch(() => ({}));
  if (body?.detail === EMAIL_NOT_VERIFIED_DETAIL) throw new EmailNotVerifiedError();
}

// Token and Session Management
export function getStoredToken(): string | null {
  if (typeof window !== 'undefined') {
    return localStorage.getItem('opphub_token');
  }
  return null;
}

export function getStoredUser(): User | null {
  if (typeof window !== 'undefined') {
    const stored = localStorage.getItem('opphub_user');
    if (stored) {
      try {
        return JSON.parse(stored);
      } catch (e) {
        console.error('Failed to parse stored user', e);
      }
    }
  }
  return null;
}

export function saveAuthSession(token: string, user: User) {
  if (typeof window !== 'undefined') {
    localStorage.setItem('opphub_token', token);
    localStorage.setItem('opphub_user', JSON.stringify(user));
  }
}

export function logoutUser() {
  if (typeof window !== 'undefined') {
    localStorage.removeItem('opphub_token');
    localStorage.removeItem('opphub_user');
  }
}

/** Only same-site paths like "/staff" are allowed as a post-login redirect (never "//evil.com"). */
export function safeNextPath(next: string | null | undefined, fallback = '/'): string {
  if (!next || !next.startsWith('/') || next.startsWith('//') || next.startsWith('/\\')) return fallback;
  return next;
}

/**
 * Ask the server who the stored token belongs to.
 * Resolves to the fresh user, or null when the token is missing, expired or invalid (401).
 * Throws when the server can't be reached, so a backend outage never logs anyone out.
 */
export async function fetchCurrentUser(): Promise<User | null> {
  if (!getStoredToken()) return null;
  const res = await fetch(`${API_BASE_URL}/auth/me`, { headers: getAuthHeaders() });
  if (res.status === 401) return null;
  if (!res.ok) throw new Error(`Session check failed: ${res.status}`);
  return await res.json();
}

export function getStoredLanguage(): 'en' | 'km' {
  if (typeof window !== 'undefined') {
    const lang = localStorage.getItem('opphub_language');
    if (lang === 'km' || lang === 'en') return lang;
  }
  return 'en';
}

export function saveStoredLanguage(lang: 'en' | 'km') {
  if (typeof window !== 'undefined') {
    localStorage.setItem('opphub_language', lang);
  }
}

/** FastAPI sends `detail` as a string, or as a list of field errors for 422 responses. */
function errorDetail(detail: unknown): string {
  if (typeof detail === 'string') return detail;
  if (Array.isArray(detail)) {
    return detail
      .map(d => (d && typeof d === 'object' && 'msg' in d ? String((d as { msg: unknown }).msg) : ''))
      .filter(Boolean)
      .join('; ');
  }
  return '';
}

function getAuthHeaders(extraHeaders: Record<string, string> = {}): Record<string, string> {
  const token = getStoredToken();
  const headers: Record<string, string> = {
    Accept: 'application/json',
    ...extraHeaders,
  };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  return headers;
}

// ----------------- Opportunities -----------------

/** Catalogue filters as API query parameters. Shared by the list and the counts so they always agree. */
function filterParams(filters?: Partial<FilterState>, { includeCategory = true } = {}): URLSearchParams {
  const params = new URLSearchParams();
  if (filters) {
    if (filters.searchQuery?.trim()) params.append('q', filters.searchQuery.trim());
    if (includeCategory && filters.category && filters.category !== 'all') params.append('category', filters.category);
    if (filters.locationType && filters.locationType !== 'all') params.append('location_type', filters.locationType);
    if (filters.provinceCity) params.append('province_city', filters.provinceCity);
    if (filters.country) params.append('country', filters.country);
    if (filters.workFormat && filters.workFormat !== 'all') params.append('work_format', filters.workFormat);
    if (filters.visaSponsorshipOnly) params.append('visa_sponsorship', 'true');
    if (filters.verifiedOnly) params.append('is_verified', 'true');
    if (filters.closingSoonOnly) params.append('closing_soon', 'true');
    if (filters.fieldOfStudy) params.append('field_of_study', filters.fieldOfStudy);
    if (filters.educationLevel) params.append('education_level', filters.educationLevel);
    if (filters.highMatchOnly) params.append('min_match', String(HIGH_MATCH_THRESHOLD));
  }
  return params;
}

export const CATALOGUE_PAGE_SIZE = 24;
const MAX_PAGE_SIZE = 100; // the API's limit

/**
 * One page of listings. `logSearch` records the keyword for staff search analytics
 * (only the public catalogue sets it, and only page 1 is counted).
 */
export async function fetchOpportunities(
  filters?: Partial<FilterState>,
  { page = 1, pageSize = MAX_PAGE_SIZE, logSearch = false }: { page?: number; pageSize?: number; logSearch?: boolean } = {}
): Promise<OpportunityPage> {
  const params = filterParams(filters);
  params.append('page', String(page));
  params.append('page_size', String(Math.min(pageSize, MAX_PAGE_SIZE)));
  if (logSearch) params.append('log_search', 'true');

  const response = await fetch(`${API_BASE_URL}/opportunities?${params.toString()}`, {
    headers: getAuthHeaders(),
  });

  if (!response.ok) {
    throw new Error(`Failed to fetch opportunities: ${response.statusText}`);
  }

  const data = await response.json();
  return { items: data.items || [], total: data.total || 0 };
}

/** Every listing matching the filters, following pages (dashboards that need the full list). */
export async function fetchAllOpportunities(filters?: Partial<FilterState>): Promise<OpportunityPage> {
  const first = await fetchOpportunities(filters, { page: 1 });
  const items = [...first.items];
  const pages = Math.ceil(first.total / MAX_PAGE_SIZE);
  for (let page = 2; page <= pages; page++) {
    items.push(...(await fetchOpportunities(filters, { page })).items);
  }
  return { items, total: first.total };
}

/** Count that someone opened a listing. Fire-and-forget: analytics must never break the page. */
export function recordOpportunityView(opportunityId: number): void {
  fetch(`${API_BASE_URL}/opportunities/${opportunityId}/view`, {
    method: 'POST',
    headers: getAuthHeaders(),
    keepalive: true,
  }).catch(() => {});
}

/** Listings per category under the current filters (ignoring the category filter itself). */
export async function fetchCategoryCounts(filters?: Partial<FilterState>): Promise<Record<string, number>> {
  try {
    const params = filterParams(filters, { includeCategory: false });
    const res = await fetch(`${API_BASE_URL}/opportunities/counts?${params.toString()}`, {
      headers: getAuthHeaders(),
    });
    if (res.ok) {
      return await res.json();
    }
  } catch (err) {
    console.error('Failed to load category counts', err);
  }
  return { all: 0, job: 0, internship: 0, scholarship: 0, upskilling: 0, school_work: 0 };
}

// Listings the signed-in teacher/staff/admin posted themselves, newest first.
export async function fetchMyOpportunities(): Promise<Opportunity[]> {
  const res = await fetch(`${API_BASE_URL}/opportunities/mine`, {
    headers: getAuthHeaders(),
  });
  if (!res.ok) {
    const errorData = await res.json().catch(() => ({}));
    throw new Error(errorData.detail || "Couldn't load your postings");
  }
  return await res.json();
}

export async function fetchOpportunityById(id: number): Promise<Opportunity | null> {
  const res = await fetch(`${API_BASE_URL}/opportunities/${id}`, {
    headers: getAuthHeaders(),
  });
  if (!res.ok) {
    return null;
  }
  return await res.json();
}

export async function createOpportunity(oppData: Partial<Opportunity>): Promise<Opportunity> {
  const res = await fetch(`${API_BASE_URL}/opportunities`, {
    method: 'POST',
    headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(oppData),
  });

  if (!res.ok) {
    const errorData = await res.json().catch(() => ({}));
    throw new Error(errorData.detail || 'Failed to create opportunity');
  }

  return await res.json();
}

export async function updateOpportunity(oppId: number, oppData: Partial<Opportunity>): Promise<Opportunity> {
  const res = await fetch(`${API_BASE_URL}/opportunities/${oppId}`, {
    method: 'PUT',
    headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(oppData),
  });

  if (!res.ok) {
    const errorData = await res.json().catch(() => ({}));
    throw new Error(errorData.detail || 'Failed to update opportunity');
  }

  return await res.json();
}

export async function deleteOpportunity(oppId: number): Promise<void> {
  const res = await fetch(`${API_BASE_URL}/opportunities/${oppId}`, {
    method: 'DELETE',
    headers: getAuthHeaders(),
  });

  if (!res.ok) {
    const errorData = await res.json().catch(() => ({}));
    throw new Error(errorData.detail || 'Failed to delete opportunity');
  }
}

// ----------------- Authentication & User Management -----------------

export async function loginUser(email: string, password: string): Promise<AuthResponse> {
  const formData = new URLSearchParams();
  formData.append('username', email);
  formData.append('password', password);

  const response = await fetch(`${API_BASE_URL}/auth/login`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      Accept: 'application/json',
    },
    body: formData.toString(),
  });

  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(err.detail || 'Invalid email or password');
  }

  const data: AuthResponse = await response.json();
  saveAuthSession(data.access_token, data.user);
  return data;
}

export async function registerUser(userData: {
  email: string;
  password: string;
  full_name: string;
  role: 'student' | 'teacher' | 'staff' | 'public';
  field_of_study?: string;
  education_level?: string;
  skills?: string;
}): Promise<RegisterResult> {
  const response = await fetch(`${API_BASE_URL}/auth/register`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify(userData),
  });

  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(errorDetail(err.detail) || 'Registration failed');
  }

  return await response.json();
}

/** Confirm the 6-digit code from the sign-up email. Stores the now-verified user. */
export async function verifyEmail(code: string): Promise<User> {
  const res = await fetch(`${API_BASE_URL}/auth/verify-email`, {
    method: 'POST',
    headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ code }),
  });
  const body = await res.json().catch(() => ({}));
  if (res.status === 429) {
    throw new RateLimitError(errorDetail(body.detail) || 'Too many tries', Number(res.headers.get('Retry-After')) || 60);
  }
  if (!res.ok) throw new Error(errorDetail(body.detail) || 'Could not verify the code');
  const token = getStoredToken();
  if (token) saveAuthSession(token, body.user);
  return body.user;
}

/** Email a new code. Rejects with RateLimitError (retryAfter seconds) inside the cooldown. */
export async function resendVerificationCode(): Promise<{ sent: boolean; already_verified: boolean; retry_after: number }> {
  const res = await fetch(`${API_BASE_URL}/auth/resend-code`, { method: 'POST', headers: getAuthHeaders() });
  const body = await res.json().catch(() => ({}));
  if (res.status === 429) {
    throw new RateLimitError(errorDetail(body.detail) || 'Please wait', Number(res.headers.get('Retry-After')) || 60);
  }
  if (!res.ok) throw new Error(errorDetail(body.detail) || 'Could not send a new code');
  return body;
}

/** Upload a CV (PDF). The server reads it, suggests skills and does not keep the file. */
export async function uploadCv(file: File): Promise<CvUploadResult> {
  const form = new FormData();
  form.append('file', file);
  // No Content-Type here: the browser adds the multipart boundary itself.
  const res = await fetch(`${API_BASE_URL}/auth/cv`, { method: 'POST', headers: getAuthHeaders(), body: form });
  await throwIfNotVerified(res);
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(errorDetail(body.detail) || 'Could not upload the CV');
  return body;
}

/** Forget the CV upload (file name and CV skills). Profile skills stay as they are. */
export async function removeCv(): Promise<void> {
  const res = await fetch(`${API_BASE_URL}/auth/cv`, { method: 'DELETE', headers: getAuthHeaders() });
  await throwIfNotVerified(res);
  if (!res.ok) throw new Error('Could not remove the CV');
}

export async function updateUserProfile(profileData: Partial<User>): Promise<User> {
  const res = await fetch(`${API_BASE_URL}/auth/profile`, {
    method: 'PUT',
    headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(profileData),
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || 'Failed to update profile');
  }

  const updated: User = await res.json();
  const token = getStoredToken();
  if (token) {
    saveAuthSession(token, updated);
  }
  return updated;
}

export async function fetchAlertSettings(): Promise<AlertSettings> {
  const res = await fetch(`${API_BASE_URL}/auth/alert-settings`, {
    headers: getAuthHeaders(),
  });

  if (!res.ok) {
    throw new Error('Failed to fetch alert settings');
  }

  return await res.json();
}

export async function updateAlertSettings(settings: AlertSettings): Promise<void> {
  const res = await fetch(`${API_BASE_URL}/auth/alert-settings`, {
    method: 'PUT',
    headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(settings),
  });

  if (!res.ok) {
    throw new Error('Failed to update alert settings');
  }
}

export async function fetchAdminUsers(role?: string, query?: string): Promise<User[]> {
  const params = new URLSearchParams();
  if (role && role !== 'all') params.append('role', role);
  if (query) params.append('q', query);

  const res = await fetch(`${API_BASE_URL}/auth/users?${params.toString()}`, {
    headers: getAuthHeaders(),
  });

  if (!res.ok) {
    throw new Error('Failed to fetch users');
  }

  return await res.json();
}

export async function updateUserRole(userId: number, newRole: UserRole): Promise<User> {
  const res = await fetch(`${API_BASE_URL}/auth/users/${userId}/role`, {
    method: 'PUT',
    headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ role: newRole }),
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || 'Failed to update user role');
  }

  return await res.json();
}

export async function adminCreateUser(userData: {
  email: string;
  password: string;
  full_name: string;
  role: UserRole;
  field_of_study?: string;
  education_level?: string;
  skills?: string;
}): Promise<User> {
  const res = await fetch(`${API_BASE_URL}/auth/users`, {
    method: 'POST',
    headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(userData),
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || 'Failed to create user');
  }

  return await res.json();
}

export async function adminDeleteUser(userId: number): Promise<void> {
  const res = await fetch(`${API_BASE_URL}/auth/users/${userId}`, {
    method: 'DELETE',
    headers: getAuthHeaders(),
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || 'Failed to delete user');
  }
}

// ----------------- Tracking & Applications -----------------

export async function fetchApplications(): Promise<Record<number, ApplicationStatus>> {
  const res = await fetch(`${API_BASE_URL}/tracking/applications`, {
    headers: getAuthHeaders(),
  });

  if (res.status === 401) {
    throw new Error('Your session has expired. Please log in again.');
  }
  if (!res.ok) {
    return {};
  }

  const list = await res.json();
  const map: Record<number, ApplicationStatus> = {};
  for (const item of list) {
    map[item.opportunity_id] = item.status;
  }
  return map;
}

/**
 * The student's tracked applications with their listings embedded, so the tracker board works
 * even for listings that aren't on the catalogue page currently loaded.
 */
export async function fetchTrackedApplications(): Promise<{
  statuses: Record<number, ApplicationStatus>;
  opportunities: Opportunity[];
}> {
  const res = await fetch(`${API_BASE_URL}/tracking/applications`, { headers: getAuthHeaders() });
  if (res.status === 401) {
    throw new Error('Your session has expired. Please log in again.');
  }
  if (!res.ok) return { statuses: {}, opportunities: [] };
  const list: ApplicationTrackerItem[] = await res.json();
  const statuses: Record<number, ApplicationStatus> = {};
  const opportunities: Opportunity[] = [];
  for (const item of list) {
    statuses[item.opportunity_id] = item.status;
    if (item.opportunity) opportunities.push(item.opportunity);
  }
  return { statuses, opportunities };
}

/** Ids of every listing the user bookmarked (not just the ones on the loaded page). */
/** Every listing the signed-in user bookmarked (empty when signed out or on error). */
export async function fetchBookmarks(): Promise<Opportunity[]> {
  const res = await fetch(`${API_BASE_URL}/tracking/bookmarks`, { headers: getAuthHeaders() });
  if (!res.ok) return [];
  return await res.json();
}

export async function fetchBookmarkIds(): Promise<number[]> {
  return (await fetchBookmarks()).map(o => o.id);
}

export async function applyToOpportunity(
  opportunityId: number,
  notes?: string
): Promise<{ success: boolean; data?: unknown }> {
  const res = await fetch(`${API_BASE_URL}/tracking/applications`, {
    method: 'POST',
    headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({
      opportunity_id: opportunityId,
      status: 'applied',
      notes: notes || 'Submitted directly via OpportunityHub Student Portal',
    }),
  });

  await throwIfNotVerified(res);
  if (!res.ok) {
    throw new Error('Failed to submit application');
  }

  const data = await res.json();
  return { success: true, data };
}

export async function updateApplicationTracker(
  opportunityId: number,
  status: ApplicationStatus,
  notes?: string
): Promise<void> {
  const res = await fetch(`${API_BASE_URL}/tracking/applications`, {
    method: 'POST',
    headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({
      opportunity_id: opportunityId,
      status: status,
      // null tells the server to keep the existing notes (undefined would drop the key).
      notes: notes ?? null,
    }),
  });

  await throwIfNotVerified(res);
  if (!res.ok) {
    throw new Error('Failed to update application tracker');
  }
}

export async function toggleBookmarkApi(opportunityId: number): Promise<boolean> {
  const res = await fetch(`${API_BASE_URL}/tracking/bookmarks/${opportunityId}`, {
    method: 'POST',
    headers: getAuthHeaders(),
  });

  await throwIfNotVerified(res);
  if (!res.ok) {
    throw new Error('Failed to toggle bookmark');
  }

  const data = await res.json();
  return !!data.bookmarked;
}

export async function fetchCuratedCollections(): Promise<CuratedCollection[]> {
  const res = await fetch(`${API_BASE_URL}/tracking/curated`, {
    headers: getAuthHeaders(),
  });

  if (!res.ok) {
    return [];
  }

  const list = await res.json();
  return list.map((c: { id: number; title: string; target_group?: string; description?: string; opportunity_ids?: string; created_at?: string }) => ({
    id: c.id,
    title: c.title,
    author: 'Faculty & Career Services',
    targetGroup: c.target_group || 'University Cohort',
    description: c.description || '',
    opportunityIds: c.opportunity_ids ? c.opportunity_ids.split(',').map((x: string) => parseInt(x, 10)).filter((n: number) => !isNaN(n)) : [],
    createdAt: c.created_at ? new Date(c.created_at).toLocaleDateString() : 'Recent',
  }));
}

export async function createCuratedCollection(data: {
  title: string;
  description?: string;
  opportunity_ids: number[];
  target_group?: string;
}): Promise<CuratedCollection> {
  const res = await fetch(`${API_BASE_URL}/tracking/curated`, {
    method: 'POST',
    headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(data),
  });

  if (!res.ok) {
    throw new Error('Failed to create curated collection');
  }

  const c = await res.json();
  return {
    id: c.id,
    title: c.title,
    author: 'Teacher / Faculty',
    targetGroup: c.target_group || 'All Cohorts',
    description: c.description || '',
    opportunityIds: c.opportunity_ids ? c.opportunity_ids.split(',').map((x: string) => parseInt(x, 10)).filter((n: number) => !isNaN(n)) : [],
    createdAt: 'Just now',
  };
}

export async function deleteCuratedCollection(collectionId: number): Promise<void> {
  const res = await fetch(`${API_BASE_URL}/tracking/curated/${collectionId}`, {
    method: 'DELETE',
    headers: getAuthHeaders(),
  });

  if (!res.ok) {
    throw new Error('Failed to delete curated collection');
  }
}

export async function fetchStaffAnalytics(): Promise<StaffAnalyticsData> {
  const res = await fetch(`${API_BASE_URL}/tracking/analytics`, {
    headers: getAuthHeaders(),
  });

  if (!res.ok) {
    throw new Error('Failed to fetch analytics');
  }

  return await res.json();
}

// ----------------- Scrapers -----------------

export async function fetchScraperSources(filters?: {
  category?: string;
  source_type?: string;
  q?: string;
}): Promise<ScraperSource[]> {
  const params = new URLSearchParams();
  if (filters?.category && filters.category !== 'all') params.append('category', filters.category);
  if (filters?.source_type && filters.source_type !== 'all') params.append('source_type', filters.source_type);
  if (filters?.q) params.append('q', filters.q);
  const qs = params.toString();

  const res = await fetch(`${API_BASE_URL}/scrapers/sources${qs ? `?${qs}` : ''}`, {
    headers: getAuthHeaders(),
  });

  if (!res.ok) {
    return [];
  }

  const list = await res.json();
  return list.map((s: ScraperSource) => ({
    ...s,
    successRate: s.status === 'active' ? 100 : (s.status === 'error' ? 0 : 75),
  }));
}

export async function createScraperSource(data: {
  name: string;
  target_url: string;
  source_type?: string;
  platform_name?: string;
  category: string;
  location_type?: string;
  schedule_interval?: string;
  description?: string;
}): Promise<ScraperSource> {
  const res = await fetch(`${API_BASE_URL}/scrapers/sources`, {
    method: 'POST',
    headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(data),
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(errorDetail(err.detail) || 'Failed to create scraper source');
  }

  return await res.json();
}

export async function updateScraperSource(
  sourceId: number,
  data: Partial<ScraperSource>
): Promise<ScraperSource> {
  const res = await fetch(`${API_BASE_URL}/scrapers/sources/${sourceId}`, {
    method: 'PUT',
    headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(data),
  });

  if (!res.ok) {
    throw new Error('Failed to update scraper source');
  }

  const s = await res.json();
  return { ...s, successRate: s.status === 'active' ? 100 : (s.status === 'error' ? 0 : 75) };
}

export async function retrieveSourceManually(payload: {
  target_url: string;
  source_type?: string;
  platform_name?: string;
  category?: string;
  location_type?: string;
  raw_content?: string;
  auto_publish?: boolean;
  source_id?: number;
}): Promise<ManualRetrieveResponse> {
  const res = await fetch(`${API_BASE_URL}/scrapers/retrieve-manual`, {
    method: 'POST',
    headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || 'Manual retrieval failed');
  }

  return await res.json();
}

export async function deleteScraperSource(sourceId: number): Promise<void> {
  const res = await fetch(`${API_BASE_URL}/scrapers/sources/${sourceId}`, {
    method: 'DELETE',
    headers: getAuthHeaders(),
  });

  if (!res.ok) {
    throw new Error('Failed to delete scraper source');
  }
}

export async function triggerScraperSource(sourceId: number): Promise<ScraperLog> {
  const res = await fetch(`${API_BASE_URL}/scrapers/sources/${sourceId}/run`, {
    method: 'POST',
    headers: getAuthHeaders(),
  });

  if (!res.ok) {
    throw new Error('Failed to trigger scraper run');
  }

  return await res.json();
}

export async function fetchScraperLogs(): Promise<ScraperLog[]> {
  const res = await fetch(`${API_BASE_URL}/scrapers/logs`, {
    headers: getAuthHeaders(),
  });

  if (!res.ok) {
    return [];
  }

  return await res.json();
}

// ----------------- Notifications -----------------

export async function fetchNotifications(): Promise<NotificationItem[]> {
  const res = await fetch(`${API_BASE_URL}/tracking/notifications`, {
    headers: getAuthHeaders(),
  });

  if (!res.ok) {
    return [];
  }

  return await res.json();
}
