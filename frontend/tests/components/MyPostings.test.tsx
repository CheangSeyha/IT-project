import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MyPostingsList } from '@/components/MyPostingsList';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { StaffPostModal } from '@/components/StaffPostModal';
import * as api from '@/services/api';
import { makeOpportunity } from '../fixtures';

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }));

const listHandlers = () => ({ onRetry: vi.fn(), onCreate: vi.fn(), onEdit: vi.fn(), onDelete: vi.fn() });

describe('<MyPostingsList>', () => {
  it('shows a skeleton while loading', () => {
    render(<MyPostingsList postings={[]} state="loading" {...listHandlers()} />);
    expect(screen.getByLabelText('Loading your postings')).toBeInTheDocument();
  });

  it('shows the empty state with a create button', async () => {
    const h = listHandlers();
    render(<MyPostingsList postings={[]} state="ready" {...h} />);
    expect(screen.getByText("You haven't posted anything yet")).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /post your first opportunity/i }));
    expect(h.onCreate).toHaveBeenCalled();
  });

  it('shows the error message and retries', async () => {
    const h = listHandlers();
    render(<MyPostingsList postings={[]} state="error" errorMessage="Authentication required" {...h} />);
    expect(screen.getByText('Authentication required')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /try again/i }));
    expect(h.onRetry).toHaveBeenCalled();
  });

  it('shows each post\'s review status and the reject reason (PR-16)', () => {
    const postings = [
      makeOpportunity({ id: 1, title: 'Waiting one', review_status: 'pending' }),
      makeOpportunity({ id: 2, title: 'Live one', review_status: 'approved' }),
      makeOpportunity({ id: 3, title: 'Rejected one', review_status: 'rejected', review_note: 'Add the real website.' }),
    ];
    render(<MyPostingsList postings={postings} state="ready" {...listHandlers()} />);
    expect(screen.getByText('Waiting for admin review')).toBeInTheDocument();
    expect(screen.getByText('Live')).toBeInTheDocument();
    expect(screen.getByText('Not approved')).toBeInTheDocument();
    expect(screen.getByText(/Add the real website\./)).toBeInTheDocument();
  });

  it('lists postings with View, Edit and Delete', async () => {
    const h = listHandlers();
    const opp = makeOpportunity({ id: 7, title: 'Lab Assistant', deadline: '2099-01-01T23:59:59' });
    render(<MyPostingsList postings={[opp]} state="ready" {...h} />);
    expect(screen.getByText('Lab Assistant')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /view/i })).toHaveAttribute('href', '/opportunities/7');
    expect(screen.getByText(/Posted by you/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /edit/i }));
    await userEvent.click(screen.getByRole('button', { name: /delete/i }));
    expect(h.onEdit).toHaveBeenCalledWith(opp);
    expect(h.onDelete).toHaveBeenCalledWith(opp);
  });

  it('marks past deadlines as closed', () => {
    const opp = makeOpportunity({ deadline: '2020-01-01T23:59:59' });
    render(<MyPostingsList postings={[opp]} state="ready" {...listHandlers()} />);
    expect(screen.getByText(/Closed:/)).toBeInTheDocument();
  });
});

describe('<ConfirmDialog>', () => {
  it('renders nothing when closed', () => {
    render(<ConfirmDialog isOpen={false} title="Delete?" message="x" onConfirm={vi.fn()} onCancel={vi.fn()} />);
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });

  it('confirms, cancels, and cancels on Escape', async () => {
    const onConfirm = vi.fn();
    const onCancel = vi.fn();
    render(<ConfirmDialog isOpen title="Delete this listing?" message="Gone for good" onConfirm={onConfirm} onCancel={onCancel} />);
    expect(screen.getByRole('alertdialog', { name: 'Delete this listing?' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Delete' }));
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    await userEvent.keyboard('{Escape}');
    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(onCancel).toHaveBeenCalledTimes(2);
  });

  it('disables both buttons while busy', () => {
    render(<ConfirmDialog isOpen busy title="t" message="m" onConfirm={vi.fn()} onCancel={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Deleting…' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled();
  });
});

describe('<StaffPostModal> edit mode', () => {
  beforeEach(() => vi.restoreAllMocks());

  it('pre-fills the form and saves with PUT, keeping the deadline', async () => {
    const existing = makeOpportunity({ id: 9, title: 'Old title', deadline: '2027-03-15T23:59:59' });
    const updateSpy = vi
      .spyOn(api, 'updateOpportunity')
      .mockResolvedValue({ ...existing, title: 'New title' });
    const onUpdate = vi.fn();
    const onClose = vi.fn();
    render(
      <StaffPostModal isOpen editing={existing} onClose={onClose} onAddOpportunity={vi.fn()} onUpdateOpportunity={onUpdate} />
    );

    expect(screen.getByText('Edit opportunity')).toBeInTheDocument();
    const title = screen.getByDisplayValue('Old title');
    expect(screen.getByLabelText('Deadline *')).toHaveValue('2027-03-15');

    await userEvent.clear(title);
    await userEvent.type(title, 'New title');
    await userEvent.click(screen.getByRole('button', { name: /save changes/i }));

    await waitFor(() => expect(onUpdate).toHaveBeenCalled());
    const [id, payload] = updateSpy.mock.calls[0];
    expect(id).toBe(9);
    expect(payload).toMatchObject({ title: 'New title', deadline: '2027-03-15T23:59:59' });
    expect(payload).not.toHaveProperty('source_name'); // editing never renames the source
    expect(onClose).toHaveBeenCalled();
  });

  it('offers School work as a category', () => {
    render(<StaffPostModal isOpen onClose={vi.fn()} onAddOpportunity={vi.fn()} />);
    expect(screen.getByRole('option', { name: 'School work' })).toBeInTheDocument();
    expect(screen.getByLabelText('Deadline *')).toBeRequired();
  });
});
