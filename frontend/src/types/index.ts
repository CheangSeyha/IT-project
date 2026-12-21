export type OpportunityCategory = 'job' | 'internship' | 'upskilling' | 'scholarship' | 'school_work';
export type LocationType = 'local' | 'international';
export type WorkFormat = 'on_site' | 'remote' | 'hybrid';
export type UserRole = 'public' | 'student' | 'teacher' | 'staff' | 'admin';
export type Language = 'en' | 'km';

export interface User {
  id: number;
  email: string;
  full_name: string;
  role: UserRole;
  field_of_study?: string;
  education_level?: string;
  skills?: string;
  requested_role?: UserRole | null; // teacher/staff asked for at sign-up, waiting for admin approval
  created_at?: string;
  email_verified?: boolean; // false until the emailed sign-up code is confirmed: browse only
  cv_filename?: string | null; // latest CV upload (the PDF itself is not stored)
  cv_uploaded_at?: string | null;
  cv_skills?: string | null; // skills found in the CV, comma-separated
}

export interface RegisterResult extends User {
  verification_sent: boolean; // false when the code email failed: offer "Resend code"
}

export interface CvUploadResult {
  cv_filename: string;
  cv_uploaded_at: string;
  pages: number;
  suggested_skills: string[]; // every known skill found in the CV
  new_skills: string[]; // the ones not yet in the profile
}

export interface AuthResponse {
  access_token: string;
  token_type: string;
  user: User;
}

export type ReviewStatus = 'pending' | 'approved' | 'rejected';

export interface Opportunity {
  id: number;
  title: string;
  organization: string;
  category: OpportunityCategory;
  location_type: LocationType;
  country: string;
  province_city?: string;
  work_format: WorkFormat;
  field_of_study?: string;
  education_level?: string;
  description: string;
  requirements?: string;
  skills?: string;
  salary_or_funding?: string;
  local_benefits?: string;
  visa_sponsorship: boolean;
  language_requirements?: string;
  deadline?: string;
  source_url: string;
  source_name: string;
  is_verified: boolean;
  created_by?: number | null; // user id of the poster; null for crawled listings
  // Teacher/staff posts wait for an admin; only 'approved' listings are shown to students and the public.
  review_status?: ReviewStatus;
  review_note?: string | null; // the admin's reason when rejected
  reviewed_at?: string | null;
  is_bookmarked?: boolean;
  created_at: string;
  updated_at?: string;
  // Server-computed fit with the signed-in student's profile; null for visitors, staff and empty profiles.
  match_score?: number | null;
  match_details?: MatchDetails | null;
}

export interface MatchDetails {
  matched_skills: string[];
  related_skills: string[]; // e.g. "PostgreSQL (SQL)": listing skill (your related skill)
  missing_skills: string[];
  field_match: 'strong' | 'related' | 'none' | null;
  education_match: 'meets' | 'close' | 'no' | null;
  tips: string[];
}

export type SourcePlatformType =
  | 'social_media'
  | 'job_platform'
  | 'scholarship_portal'
  | 'university'
  | 'government'
  | 'web_rss';

export interface ScraperSource {
  id: number;
  name: string;
  target_url: string;
  source_type: SourcePlatformType | string;
  platform_name: string;
  category: string;
  location_type: string;
  schedule_interval: string;
  /** scheduled: the server crawls it every schedule_interval; manual: only the Retrieve button does. */
  schedule_mode: 'scheduled' | 'manual';
  /** When the scheduler runs it next (UTC); null for manual or paused sources. */
  next_run_at: string | null;
  description?: string;
  last_run_at?: string;
  status: 'active' | 'paused' | 'error';
  items_scraped_total: number;
  parser: ScraperParser;
  detail_link_pattern: string | null;
  max_items: number;
  runs: number; // logged runs
  success_rate: number | null; // % of logged runs that succeeded; null before the first run
}

export type ScraperParser = 'auto' | 'rss' | 'jsonld';

/** What an admin enters to add (or change) a crawler source. */
export interface ScraperSourceInput {
  name: string;
  target_url: string;
  category: string;
  location_type: string;
  schedule_interval: string;
  schedule_mode: 'scheduled' | 'manual';
  parser: ScraperParser;
  detail_link_pattern: string | null;
  max_items: number;
}

export interface ManualRetrieveResponse {
  fetch_status: string;
  message: string;
  extracted: {
    title: string;
    organization: string;
    category: OpportunityCategory;
    location_type: LocationType;
    country: string;
    province_city?: string;
    work_format: WorkFormat;
    description: string;
    skills?: string;
    salary_or_funding?: string;
    source_url: string;
    source_name: string;
    is_verified: boolean;
  };
  published_opportunity_id?: number | null;
  is_duplicate: boolean;
}

export interface ScraperLog {
  id: number;
  source_name: string;
  started_at: string;
  finished_at?: string;
  status: 'SUCCESS' | 'PARTIAL' | 'ERROR' | string;
  items_found: number;
  new_items: number;
  duplicates: number;
  error_message?: string;
  triggered_by?: 'scheduled' | 'manual';
}

/** GET /scrapers/schedule: whether this server runs scheduled sources by itself. */
export interface ScheduleStatus {
  enabled: boolean;
  check_minutes: number;
  last_check_at: string | null;
}

/** A teacher/staff post waiting for admin review, with who posted it. */
export interface ReviewQueueItem extends Opportunity {
  poster_name?: string | null;
  poster_email?: string | null;
  poster_role?: string | null;
}

export interface NotificationItem {
  id: number;
  title: string;
  message: string;
  timestamp: string;
  read: boolean;
  type: 'opportunity' | 'deadline' | 'request' | 'review' | 'system';
  opportunityId?: number;
}

/** Catalogue order: newest first (default), soonest open deadline first, or by title. */
export type SortOrder = 'newest' | 'deadline' | 'title_asc' | 'title_desc';

export interface FilterState {
  sort?: SortOrder; // kept in the URL with the filters, but not counted as a filter
  searchQuery: string;
  category: OpportunityCategory | 'all';
  locationType: LocationType | 'all';
  provinceCity: string;
  country: string;
  fieldOfStudy: string;
  educationLevel: string;
  workFormat: WorkFormat | 'all';
  visaSponsorshipOnly: boolean;
  closingSoonOnly: boolean;
  verifiedOnly: boolean;
  highMatchOnly: boolean;
}

// Every number is counted from recorded events (backend/app/services/analytics.py).
export interface StaffAnalyticsData {
  opportunity_views: number;
  views_last_7_days: number;
  views_change_pct: number | null; // vs the 7 days before; null when there is nothing to compare
  unique_viewers: number; // signed-in people
  searches_last_30_days: number;
  student_bookmarks: number;
  verified_postings: number;
  top_searches: { query: string; count: number; previous_count: number; change_pct: number | null }[];
  searches_without_results: { query: string; count: number }[];
  top_viewed: { id: number; title: string; organization: string; views: number }[];
  top_listing_skills: { skill: string; listings: number }[];
  category_engagement: Record<OpportunityCategory, number>; // % of views + bookmarks
  engagement_events: number;
}

export interface OpportunityPage {
  items: Opportunity[];
  total: number;
}

export interface AlertSettings {
  frequency: 'instant' | 'daily' | 'weekly';
  email_enabled: boolean;
  telegram_enabled: boolean;
  deadline_alerts: boolean;
  scholarship_alerts: boolean;
  job_alerts: boolean;
}
