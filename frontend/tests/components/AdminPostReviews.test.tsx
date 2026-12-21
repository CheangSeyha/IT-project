// Admin queue for teacher/staff posts (docs/testing/post-review-test-plan.md, PR-14, PR-15).
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { toast } from 'sonner';
import * as api from '@/services/api';
import type { ReviewQueueItem } from '@/types';
import { AdminPostReviews } from '@/components/AdminPostReviews';
import { makeOpportunity } from '../fixtures';

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }));

const item = (overrides: Partial<ReviewQueueItem>): ReviewQueueItem => ({
  ...makeOpportunity({ id: 21, title: 'Lab Assistant', organization: 'Faculty of IT', review_status: 'pending' }),
  poster_name: 'Dara Kim',
  poster_email: 'dara@school.kh',
  poster_role: 'teacher',
  ...overrides,
});

const lab = item({});
const seminar = item({ id: 22, title: 'Career Seminar', poster_name: 'Bopha Chea', poster_role: 'staff' });
const rowFor = (title: string) => within(screen.getByRole('listitem', { name: title }));

beforeEach(() => {
  vi.restoreAllMocks();
  vi.mocked(toast.success).mockClear();
  vi.mocked(toast.error).mockClear();
});

describe('<AdminPostReviews>', () => {
  it('shows each post with who posted it (PR-14)', () => {
    render(<AdminPostReviews posts={[lab, seminar]} onReviewed={vi.fn()} />);
    expect(rowFor('Lab Assistant').getByText(/Dara Kim/)).toBeInTheDocument();
    expect(rowFor('Lab Assistant').getByText('Teacher')).toBeInTheDocument();
    expect(rowFor('Career Seminar').getByText('Career staff')).toBeInTheDocument();
    expect(rowFor('Lab Assistant').getByText('Faculty of IT', { exact: false })).toBeInTheDocument();
  });

  it('approves a post (PR-14)', async () => {
    const user = userEvent.setup();
    const spy = vi.spyOn(api, 'reviewPosting').mockResolvedValue({ ...lab, review_status: 'approved' });
    const onReviewed = vi.fn();
    render(<AdminPostReviews posts={[lab]} onReviewed={onReviewed} />);
    await user.click(rowFor('Lab Assistant').getByRole('button', { name: 'Approve' }));
    expect(spy).toHaveBeenCalledWith(21, 'approve', undefined);
    expect(onReviewed).toHaveBeenCalledWith(21, 'approve');
    expect(toast.success).toHaveBeenCalled();
  });

  it('asks for a reason before rejecting (PR-15)', async () => {
    const user = userEvent.setup();
    const spy = vi.spyOn(api, 'reviewPosting').mockResolvedValue({ ...lab, review_status: 'rejected' });
    const onReviewed = vi.fn();
    render(<AdminPostReviews posts={[lab]} onReviewed={onReviewed} />);
    const row = rowFor('Lab Assistant');

    await user.click(row.getByRole('button', { name: 'Reject' }));
    const send = row.getByRole('button', { name: 'Send rejection' });
    expect(send).toBeDisabled();
    await user.type(row.getByLabelText('Reason for the poster'), '  ');
    expect(send).toBeDisabled();
    await user.type(row.getByLabelText('Reason for the poster'), 'The deadline is wrong.');
    await user.click(send);
    expect(spy).toHaveBeenCalledWith(21, 'reject', 'The deadline is wrong.');
    expect(onReviewed).toHaveBeenCalledWith(21, 'reject');
  });

  it('keeps the post and shows the error when saving fails (PR-15)', async () => {
    const user = userEvent.setup();
    vi.spyOn(api, 'reviewPosting').mockRejectedValue(new Error('This post is not waiting for review'));
    const onReviewed = vi.fn();
    render(<AdminPostReviews posts={[lab]} onReviewed={onReviewed} />);
    await user.click(rowFor('Lab Assistant').getByRole('button', { name: 'Approve' }));
    expect(onReviewed).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalledWith('This post is not waiting for review');
    expect(rowFor('Lab Assistant').getByRole('button', { name: 'Approve' })).toBeEnabled();
  });

  it('says so when nothing waits, and offers a retry on error (PR-15)', async () => {
    const user = userEvent.setup();
    const onRetry = vi.fn();
    const { rerender } = render(<AdminPostReviews posts={[]} onReviewed={vi.fn()} />);
    expect(screen.getByText('No posts waiting for review')).toBeInTheDocument();
    rerender(<AdminPostReviews posts={null} error="Failed to load posts" onRetry={onRetry} onReviewed={vi.fn()} />);
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(onRetry).toHaveBeenCalled();
  });
});
