// Admin queue for teacher/staff account requests (docs/testing/role-request-queue-test-plan.md).
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { toast } from 'sonner';
import * as api from '@/services/api';
import type { User } from '@/types';
import { AdminRoleRequests } from '@/components/AdminRoleRequests';

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }));

const request = (overrides: Partial<User>): User => ({
  id: 10,
  email: 'dara@school.kh',
  full_name: 'Dara Kim',
  role: 'student',
  requested_role: 'teacher',
  email_verified: true,
  created_at: '2026-12-01T08:00:00',
  ...overrides,
});

const verified = request({});
const unverified = request({ id: 11, email: 'vanna@school.kh', full_name: 'Vanna Lim', requested_role: 'staff', email_verified: false });

const rowFor = (name: string) => screen.getByRole('listitem', { name });

beforeEach(() => {
  vi.restoreAllMocks();
  vi.mocked(toast.success).mockClear();
  vi.mocked(toast.error).mockClear();
});

describe('<AdminRoleRequests>', () => {
  it('shows who is waiting, for which role, and whether the email is verified (RQ-11)', () => {
    render(<AdminRoleRequests requests={[verified, unverified]} onDecided={vi.fn()} />);
    const dara = within(rowFor('Dara Kim'));
    expect(dara.getByText('dara@school.kh')).toBeInTheDocument();
    expect(dara.getByText('Teacher')).toBeInTheDocument();
    expect(dara.getByText('Email verified')).toBeInTheDocument();
    const vanna = within(rowFor('Vanna Lim'));
    expect(vanna.getByText('Career staff')).toBeInTheDocument();
    expect(vanna.getByText('Email not verified')).toBeInTheDocument();
  });

  it('blocks Approve until the email is verified, and approves a verified request (RQ-12)', async () => {
    const user = userEvent.setup();
    const decide = vi.spyOn(api, 'decideRoleRequest').mockResolvedValue({ ...verified, role: 'teacher', requested_role: null });
    const onDecided = vi.fn();
    render(<AdminRoleRequests requests={[verified, unverified]} onDecided={onDecided} />);

    expect(within(rowFor('Vanna Lim')).getByRole('button', { name: 'Approve' })).toBeDisabled();
    await user.click(within(rowFor('Dara Kim')).getByRole('button', { name: 'Approve' }));
    expect(decide).toHaveBeenCalledWith(10, 'approve');
    expect(onDecided).toHaveBeenCalledWith(10, 'approve');
    expect(toast.success).toHaveBeenCalled();
  });

  it('asks once more before declining, then declines (RQ-13)', async () => {
    const user = userEvent.setup();
    const decide = vi.spyOn(api, 'decideRoleRequest').mockResolvedValue({ ...unverified, requested_role: null });
    const onDecided = vi.fn();
    render(<AdminRoleRequests requests={[unverified]} onDecided={onDecided} />);
    const row = within(rowFor('Vanna Lim'));

    await user.click(row.getByRole('button', { name: 'Decline' }));
    expect(decide).not.toHaveBeenCalled();
    await user.click(row.getByRole('button', { name: 'Cancel' }));
    await user.click(row.getByRole('button', { name: 'Decline' }));
    await user.click(row.getByRole('button', { name: 'Yes, decline' }));
    expect(decide).toHaveBeenCalledWith(11, 'decline');
    expect(onDecided).toHaveBeenCalledWith(11, 'decline');
  });

  it('keeps the row and shows the error when saving fails (RQ-13)', async () => {
    const user = userEvent.setup();
    vi.spyOn(api, 'decideRoleRequest').mockRejectedValue(new Error('This user has no pending role request'));
    const onDecided = vi.fn();
    render(<AdminRoleRequests requests={[verified]} onDecided={onDecided} />);
    await user.click(within(rowFor('Dara Kim')).getByRole('button', { name: 'Approve' }));
    expect(onDecided).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalledWith('This user has no pending role request');
    expect(within(rowFor('Dara Kim')).getByRole('button', { name: 'Approve' })).toBeEnabled();
  });

  it('says so when nobody is waiting (RQ-14)', () => {
    render(<AdminRoleRequests requests={[]} onDecided={vi.fn()} />);
    expect(screen.getByText('No requests waiting')).toBeInTheDocument();
  });

  it('shows a loading state and a retry on error', async () => {
    const user = userEvent.setup();
    const onRetry = vi.fn();
    const { rerender } = render(<AdminRoleRequests requests={null} onDecided={vi.fn()} />);
    expect(screen.getByText(/loading requests/i)).toBeInTheDocument();
    rerender(<AdminRoleRequests requests={null} error="Failed to load account requests" onRetry={onRetry} onDecided={vi.fn()} />);
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(onRetry).toHaveBeenCalled();
  });
});
