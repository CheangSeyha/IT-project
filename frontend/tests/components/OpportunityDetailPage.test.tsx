import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import OpportunityDetailPage from '@/app/opportunities/[id]/page';
import * as api from '@/services/api';
import { toast } from 'sonner';
import { routerMock } from '../router-mock';
import { makeOpportunity, student } from '../fixtures';

vi.mock('next/navigation', () => ({
  useParams: () => ({ id: '1' }),
  useRouter: () => routerMock,
  usePathname: () => '/opportunities/1',
  useSearchParams: () => new URLSearchParams(routerMock.search),
}));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }));

describe('<OpportunityDetailPage>', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.mocked(toast.info).mockReset();
    vi.mocked(toast.error).mockReset();
    vi.mocked(toast.success).mockReset();
    vi.spyOn(api, 'recordOpportunityView').mockResolvedValue();
  });

  it('renders listing details, skills, official link, and records a view', async () => {
    const opp = makeOpportunity({
      id: 1,
      title: 'Backend Engineering Intern',
      organization: 'Wing Bank',
      skills: 'Python, SQL',
      source_url: 'https://example.com/apply',
    });
    vi.spyOn(api, 'fetchOpportunityById').mockResolvedValue(opp);

    render(<OpportunityDetailPage />);

    expect(await screen.findByText('Backend Engineering Intern')).toBeInTheDocument();
    expect(screen.getByText('Wing Bank')).toBeInTheDocument();
    expect(screen.getByText('Python')).toBeInTheDocument();
    expect(screen.getByText('SQL')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /apply on official website/i })).toHaveAttribute('href', 'https://example.com/apply');
    expect(api.recordOpportunityView).toHaveBeenCalledWith(1);
  });

  it('prompts signed-out visitors to sign in when clicking Bookmark', async () => {
    vi.spyOn(api, 'fetchOpportunityById').mockResolvedValue(makeOpportunity({ id: 1 }));
    const bookmarkSpy = vi.spyOn(api, 'toggleBookmarkApi').mockResolvedValue(true);

    render(<OpportunityDetailPage />);
    await screen.findByText('Backend Intern');

    await userEvent.click(screen.getByRole('button', { name: /bookmark/i }));

    expect(toast.info).toHaveBeenCalled();
    expect(bookmarkSpy).not.toHaveBeenCalled();
  });

  // Known issue C2 (Sprint 3 review): /opportunities/[id] omits match_score and match_details.
  it.fails('shows the student match score and skill breakdown on the detail page (C2)', async () => {
    api.saveAuthSession('tok', { ...student, email_verified: true });
    vi.spyOn(api, 'fetchOpportunityById').mockResolvedValue(
      makeOpportunity({
        id: 1,
        match_score: 78,
        match_details: {
          matched_skills: ['Python'],
          related_skills: [],
          missing_skills: ['Docker'],
          field_match: 'strong',
          education_match: 'meets',
          tips: [],
        },
      })
    );

    render(<OpportunityDetailPage />);
    await screen.findByText('Backend Intern');

    expect(screen.getByText(/78%/)).toBeInTheDocument();
    expect(screen.getByText(/Docker/)).toBeInTheDocument();
  });

  // Known issue: handleToggleBookmark flips local state optimistically and never reverts on API error.
  it.fails('reverts the bookmark button back to Bookmark if toggleBookmarkApi fails', async () => {
    api.saveAuthSession('tok', student);
    vi.spyOn(api, 'fetchOpportunityById').mockResolvedValue(makeOpportunity({ id: 1, is_bookmarked: false }));
    vi.spyOn(api, 'toggleBookmarkApi').mockRejectedValue(new Error('Please verify your email'));

    render(<OpportunityDetailPage />);
    await screen.findByText('Backend Intern');

    await userEvent.click(screen.getByRole('button', { name: /bookmark/i }));
    await waitFor(() => expect(toast.error).toHaveBeenCalled());

    expect(screen.getByRole('button', { name: /bookmark/i })).toBeInTheDocument();
  });
});
