import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MatchBadge, matchTier } from '@/components/MatchBadge';
import { OpportunityModal } from '@/components/OpportunityModal';
import { OpportunityCard } from '@/components/OpportunityCard';
import * as api from '@/services/api';
import type { MatchDetails } from '@/types';
import { makeOpportunity, student } from '../fixtures';

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }));

const details = (over: Partial<MatchDetails> = {}): MatchDetails => ({
  matched_skills: ['Python', 'React'],
  related_skills: ['PostgreSQL (SQL)'],
  missing_skills: ['Docker'],
  field_match: 'strong',
  education_match: 'close',
  tips: ['Usually needs a bachelor\'s degree; check if final-year students can apply.'],
  ...over,
});

describe('<MatchBadge>', () => {
  it('renders nothing without a score, and never a stray 0', () => {
    const { container } = render(<MatchBadge score={null} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('shows 0% for a real zero score', () => {
    render(<MatchBadge score={0} />);
    expect(screen.getByText('0%')).toBeInTheDocument();
  });

  it.each([[100, 'high'], [60, 'high'], [59, 'partial'], [35, 'partial'], [34, 'low'], [0, 'low']])(
    '%i%% is %s', (score, tier) => expect(matchTier(score)).toBe(tier),
  );
});

describe('<OpportunityCard> match badge', () => {
  const handlers = { onSelect: vi.fn(), onToggleBookmark: vi.fn(), onTrack: vi.fn(), onApply: vi.fn() };

  it('shows the server score', () => {
    render(<OpportunityCard opportunity={makeOpportunity({ match_score: 62 })} {...handlers} />);
    expect(screen.getByTitle('62% match with your profile')).toBeInTheDocument();
  });

  it('shows no badge for visitors', () => {
    render(<OpportunityCard opportunity={makeOpportunity({ match_score: null })} {...handlers} />);
    expect(screen.queryByTitle(/match with your profile/)).not.toBeInTheDocument();
  });
});

describe('<OpportunityModal> Profile Match tab', () => {
  const open = (opp = makeOpportunity()) =>
    render(<OpportunityModal opportunity={opp} onClose={vi.fn()} onToggleBookmark={vi.fn()} onUpdateStatus={vi.fn()} />);

  it('shows the real score and reasons', async () => {
    open(makeOpportunity({ match_score: 62, match_details: details() }));
    await userEvent.click(screen.getByRole('button', { name: /Profile Match \(62%\)/ }));
    expect(screen.getByRole('progressbar', { name: 'Profile match' })).toHaveAttribute('aria-valuenow', '62');
    expect(screen.getByText('Python, React')).toBeInTheDocument();
    expect(screen.getByText('PostgreSQL (SQL)')).toBeInTheDocument();
    expect(screen.getByText('Docker')).toBeInTheDocument();
    expect(screen.getByText('Your field of study matches this listing.')).toBeInTheDocument();
    expect(screen.getByText(/one step away/)).toBeInTheDocument();
    expect(screen.getByText(/final-year students/)).toBeInTheDocument();
    expect(screen.queryByText('85%')).not.toBeInTheDocument();
  });

  it('hides empty sections', async () => {
    open(makeOpportunity({ match_score: 100, match_details: details({ related_skills: [], missing_skills: [], tips: [] }) }));
    await userEvent.click(screen.getByRole('button', { name: /Profile Match/ }));
    expect(screen.queryByText(/Skills to build/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Related skills/)).not.toBeInTheDocument();
  });

  it('asks visitors to sign in instead of inventing a score', async () => {
    open(makeOpportunity({ match_score: null, match_details: null }));
    const tab = screen.getByRole('button', { name: 'Profile Match' });
    await userEvent.click(tab);
    expect(screen.getByText(/Sign in as a student/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/login');
  });

  it('asks a student with an empty profile to complete it', async () => {
    api.saveAuthSession('tok', { ...student, skills: undefined });
    open(makeOpportunity({ match_score: null, match_details: null }));
    await userEvent.click(screen.getByRole('button', { name: 'Profile Match' }));
    expect(screen.getByRole('link', { name: 'Complete my profile' })).toHaveAttribute('href', '/profile');
  });
});

describe('canGetMatchScores', () => {
  it.each([
    [null, false],
    [{ ...student, skills: 'Python' }, true],
    [{ ...student, role: 'public' as const, field_of_study: 'IT' }, true],
    [{ ...student, skills: '  ', field_of_study: '', education_level: undefined }, false],
    [{ ...student, role: 'staff' as const, skills: 'Python' }, false],
  ])('%o -> %s', (user, expected) => expect(api.canGetMatchScores(user)).toBe(expected));
});
