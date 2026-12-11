import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { StaffAnalyticsView, ChangeBadge } from '@/components/StaffAnalyticsView';
import * as api from '@/services/api';
import type { StaffAnalyticsData } from '@/types';

const empty: StaffAnalyticsData = {
  opportunity_views: 0, views_last_7_days: 0, views_change_pct: null, unique_viewers: 0, searches_last_30_days: 0,
  student_bookmarks: 0, applications_started: 0, verified_postings: 13,
  top_searches: [], searches_without_results: [], top_viewed: [], top_listing_skills: [],
  category_engagement: { job: 0, internship: 0, scholarship: 0, upskilling: 0, school_work: 0 },
  engagement_events: 0,
};

beforeEach(() => vi.restoreAllMocks());

describe('<StaffAnalyticsView>', () => {
  it('shows honest empty states instead of invented numbers', async () => {
    vi.spyOn(api, 'fetchStaffAnalytics').mockResolvedValue(empty);
    render(<StaffAnalyticsView />);
    expect(await screen.findByText('No searches recorded yet.')).toBeInTheDocument();
    expect(screen.getByText('No listing views recorded yet.')).toBeInTheDocument();
    expect(screen.getByText('No views, bookmarks or applications yet.')).toBeInTheDocument();
    expect(screen.getByText('13 verified postings')).toBeInTheDocument();
  });

  it('shows real searches, views and engagement', async () => {
    vi.spyOn(api, 'fetchStaffAnalytics').mockResolvedValue({
      ...empty,
      views_last_7_days: 3, views_change_pct: 50, opportunity_views: 5,
      top_searches: [{ query: 'python', count: 3, previous_count: 2, change_pct: 50 }],
      searches_without_results: [{ query: 'underwater basket weaving', count: 1 }],
      top_viewed: [{ id: 7, title: 'Remote Junior Data Engineer', organization: 'ASEAN Insights', views: 4 }],
      top_listing_skills: [{ skill: 'Python', listings: 5 }],
      category_engagement: { job: 75, internship: 0, scholarship: 25, upskilling: 0, school_work: 0 },
      engagement_events: 4,
    });
    render(<StaffAnalyticsView />);
    expect(await screen.findByText('“python”')).toBeInTheDocument();
    expect(screen.getByText(/3 searches · 2 the month before/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Remote Junior Data Engineer' })).toHaveAttribute('href', '/opportunities/7');
    expect(screen.getByRole('progressbar', { name: 'Jobs engagement' })).toHaveAttribute('aria-valuenow', '75');
    expect(screen.getByRole('progressbar', { name: 'School work and research engagement' })).toBeInTheDocument();
    expect(screen.getByText('“underwater basket weaving”')).toBeInTheDocument();
    expect(screen.getByText('· 5 listings')).toBeInTheDocument();
  });

  it('offers a retry when loading fails', async () => {
    const spy = vi.spyOn(api, 'fetchStaffAnalytics').mockRejectedValueOnce(new Error('down')).mockResolvedValueOnce(empty);
    render(<StaffAnalyticsView />);
    await userEvent.click(await screen.findByRole('button', { name: /try again/i }));
    expect(await screen.findByText('No searches recorded yet.')).toBeInTheDocument();
    expect(spy).toHaveBeenCalledTimes(2);
  });
});

describe('<ChangeBadge>', () => {
  it.each([[50, '+50%'], [-20, '-20%'], [0, '0%'], [null, 'new']])('%s -> %s', (pct, text) => {
    render(<ChangeBadge pct={pct} />);
    expect(screen.getByText(text)).toBeInTheDocument();
  });
});
