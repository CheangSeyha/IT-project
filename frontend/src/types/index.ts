export type OpportunityCategory = 'job' | 'internship' | 'upskilling' | 'scholarship' | 'school_work';
export type LocationType = 'local' | 'international';
export type WorkFormat = 'on_site' | 'remote' | 'hybrid';
export type ApplicationStatus = 'saved' | 'preparing' | 'applied' | 'interviewing' | 'offered' | 'rejected';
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
  created_at?: string;
}

export interface AuthResponse {
  access_token: string;
  token_type: string;
  user: User;
}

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
  is_bookmarked?: boolean;
  created_at: string;
  updated_at?: string;
  matchScore?: number; // Calculated match percentage for students (e.g. 92%)
}

export interface ApplicationTrackerItem {
  id: number;
  user_id: number;
  opportunity_id: number;
  status: ApplicationStatus;
  notes?: string;
  applied_date?: string;
  interview_date?: string;
  updated_at: string;
  opportunity?: Opportunity;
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
  description?: string;
  last_run_at?: string;
  status: 'active' | 'paused' | 'error';
  items_scraped_total: number;
  successRate: number; // e.g. 98%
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
  status: string;
  items_found: number;
  new_items: number;
  duplicates: number;
  error_message?: string;
}

export interface NotificationItem {
  id: number;
  title: string;
  message: string;
  timestamp: string;
  read: boolean;
  type: 'opportunity' | 'deadline' | 'curation' | 'system';
  opportunityId?: number;
}

export interface CuratedCollection {
  id: number;
  title: string;
  author: string;
  targetGroup: string;
  description: string;
  opportunityIds: number[];
  createdAt: string;
  viewsCount: number;
}

export interface FilterState {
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

export interface StaffAnalyticsData {
  opportunity_views: number;
  student_bookmarks: number;
  applications_started: number;
  verified_postings: number;
  top_keywords: { keyword: string; count: number; growth: string }[];
  category_distribution: Record<string, number>;
}

export interface AlertSettings {
  frequency: 'instant' | 'daily' | 'weekly';
  email_enabled: boolean;
  telegram_enabled: boolean;
  deadline_alerts: boolean;
  scholarship_alerts: boolean;
  job_alerts: boolean;
}
