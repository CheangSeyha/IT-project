import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import AdminPage from '@/app/admin/page';
import { LanguageProvider } from '@/lib/i18n';
import * as api from '@/services/api';
import { toast } from 'sonner';
import type { User } from '@/types';
import { routerMock } from '../router-mock';
import { makeOpportunity, student } from '../fixtures';

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }));

const adminUser: User = { id: 99, email: 'admin@opphub.kh', full_name: 'Admin User', role: 'admin', email_verified: true };
const unverifiedStudent: User = { id: 2, email: 'unverified@opphub.kh', full_name: 'Unverified Student', role: 'student', email_verified: false };
const pendingTeacher: User = {
  id: 3,
  email: 'pending@opphub.kh',
  full_name: 'Pending Teacher',
  role: 'student',
  email_verified: true,
  requested_role: 'teacher',
};

function setupAdminApis(users: User[] = [adminUser, unverifiedStudent, pendingTeacher]) {
  vi.spyOn(api, 'fetchScraperSources').mockResolvedValue([]);
  vi.spyOn(api, 'fetchScraperLogs').mockResolvedValue([]);
  vi.spyOn(api, 'fetchOpportunities').mockResolvedValue({
    items: [makeOpportunity({ id: 11, title: 'Admin Test Listing' })],
    total: 1,
  });
  vi.spyOn(api, 'fetchNotifications').mockResolvedValue([]);
  vi.spyOn(api, 'fetchAdminUsers').mockResolvedValue(users);
}

describe('<AdminPage>', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.mocked(toast.error).mockReset();
    vi.mocked(toast.success).mockReset();
  });

  it('redirects non-admin users away from /admin', async () => {
    api.saveAuthSession('tok', student);
    render(<AdminPage />);

    await waitFor(() => expect(routerMock.replace).toHaveBeenCalledWith('/'));
    expect(toast.error).toHaveBeenCalledWith('You don’t have access to that page', expect.anything());
  });

  it('disables role promotion for unverified users and hides self-delete in User Roles & RBAC', async () => {
    api.saveAuthSession('tok', adminUser);
    setupAdminApis();
    render(<AdminPage />);

    await userEvent.click(await screen.findByRole('button', { name: /User Roles & RBAC/i }));

    const table = screen.getByRole('table');
    const unverifiedRow = (await within(table).findByText('Unverified Student')).closest('tr')!;
    const select = within(unverifiedRow).getByRole('combobox');
    expect(within(select).getByRole('option', { name: 'Teacher' })).toBeDisabled();
    expect(within(select).getByRole('option', { name: 'Staff' })).toBeDisabled();
    expect(within(select).getByRole('option', { name: 'Admin' })).toBeDisabled();
    expect(within(unverifiedRow).getByText('Email not verified')).toBeInTheDocument();

    const adminRow = within(table).getByText('Admin User').closest('tr')!;
    expect(within(adminRow).queryByTitle('Delete user')).not.toBeInTheDocument();
  });

  // Known High bug: Approve and Decline buttons for pending teacher/staff sign-ups are missing in User Roles & RBAC.
  it.fails('shows Approve and Decline buttons for pending teacher/staff role requests', async () => {
    api.saveAuthSession('tok', adminUser);
    setupAdminApis();
    render(<AdminPage />);

    await userEvent.click(await screen.findByRole('button', { name: /User Roles & RBAC/i }));
    const pendingRow = (await screen.findByText('Pending Teacher')).closest('tr')!;

    expect(within(pendingRow).getByRole('button', { name: /approve/i })).toBeInTheDocument();
  });

  // Known bug C1 (Sprint 1 review): Admin deletes a listing on one click without ConfirmDialog.
  it.fails('asks for confirmation before deleting a listing in Centralized Data (C1)', async () => {
    api.saveAuthSession('tok', adminUser);
    setupAdminApis();
    const deleteSpy = vi.spyOn(api, 'deleteOpportunity').mockResolvedValue();
    render(<AdminPage />);

    await userEvent.click(await screen.findByRole('button', { name: /Centralized Data/i }));
    await screen.findByText('Admin Test Listing');
    await userEvent.click(screen.getByTitle('Delete Listing'));

    expect(deleteSpy).not.toHaveBeenCalled();
    expect(screen.getByRole('alertdialog')).toBeInTheDocument();
  });

  // Known bug C1: Admin removes the listing optimistically before deleteOpportunity resolves and never restores it on failure.
  it.fails('keeps the listing visible when deleteOpportunity fails (C1)', async () => {
    api.saveAuthSession('tok', adminUser);
    setupAdminApis();
    vi.spyOn(api, 'deleteOpportunity').mockRejectedValue(new Error('Server error'));
    render(<AdminPage />);

    await userEvent.click(await screen.findByRole('button', { name: /Centralized Data/i }));
    await screen.findByText('Admin Test Listing');
    await userEvent.click(screen.getByTitle('Delete Listing'));

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Failed to delete opportunity'));
    expect(screen.getByText('Admin Test Listing')).toBeInTheDocument();
  });

  // Known gap B8: /admin stays in English even when Khmer language is selected.
  it.fails('translates the admin console when Khmer is selected (B8)', async () => {
    localStorage.setItem('opphub_language', 'km');
    api.saveAuthSession('tok', adminUser);
    setupAdminApis();

    render(
      <LanguageProvider>
        <AdminPage />
      </LanguageProvider>
    );

    await screen.findByText('System Health & Crawl Metrics');
    expect(screen.queryByRole('button', { name: /Centralized Data/i })).not.toBeInTheDocument();
  });

  // Known gap B7/A11y: Admin renders icon-only buttons with no accessible name (aria-label, title, or text).
  it.fails('gives every button on the admin page an accessible name (B7/A11y)', async () => {
    api.saveAuthSession('tok', adminUser);
    setupAdminApis();
    const { container } = render(<AdminPage />);

    await screen.findByText('System Health & Crawl Metrics');
    const unnamed = Array.from(container.querySelectorAll('button')).filter(btn => {
      const label = (btn.getAttribute('aria-label') || btn.getAttribute('title') || btn.textContent || '').trim();
      return label.length === 0;
    });

    expect(unnamed).toHaveLength(0);
  });
});
