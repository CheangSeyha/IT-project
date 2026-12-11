import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { RoleGuard } from '@/components/RoleGuard';
import { SessionWatcher } from '@/components/SessionWatcher';
import * as api from '@/services/api';
import { toast } from 'sonner';
import type { User } from '@/types';
import { jsonResponse, student } from '../fixtures';

const replace = vi.fn();
vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace, push: vi.fn() }),
  usePathname: () => '/staff',
}));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }));

const staff: User = { id: 3, email: 'staff@opphub.kh', full_name: 'Bopha Chea', role: 'staff' };

beforeEach(() => {
  replace.mockReset();
  vi.mocked(toast.error).mockReset();
  vi.mocked(toast.info).mockReset();
});

describe('<RoleGuard>', () => {
  const page = <div>Secret dashboard</div>;

  it('sends logged-out visitors to login and remembers where they were going', async () => {
    render(<RoleGuard allow={['staff']}>{page}</RoleGuard>);
    await waitFor(() => expect(replace).toHaveBeenCalledWith('/login?next=%2Fstaff'));
    expect(screen.queryByText('Secret dashboard')).not.toBeInTheDocument();
    expect(screen.getByText('Checking access…')).toBeInTheDocument();
  });

  it('treats a stored user without a token as logged out', async () => {
    localStorage.setItem('opphub_user', JSON.stringify(staff));
    render(<RoleGuard allow={['staff']}>{page}</RoleGuard>);
    await waitFor(() => expect(replace).toHaveBeenCalledWith('/login?next=%2Fstaff'));
  });

  it('sends the wrong role home with a message', async () => {
    api.saveAuthSession('tok', student);
    render(<RoleGuard allow={['staff', 'admin']}>{page}</RoleGuard>);
    await waitFor(() => expect(replace).toHaveBeenCalledWith('/'));
    expect(toast.error).toHaveBeenCalledWith(
      'You don’t have access to that page',
      { description: 'It is for Staff or Admin accounts.' }
    );
    expect(screen.queryByText('Secret dashboard')).not.toBeInTheDocument();
  });

  it('tells a pending staff request it is waiting for approval', async () => {
    api.saveAuthSession('tok', { ...student, requested_role: 'staff' });
    render(<RoleGuard allow={['staff', 'admin']}>{page}</RoleGuard>);
    await waitFor(() => expect(replace).toHaveBeenCalledWith('/opportunities'));
    expect(toast.info).toHaveBeenCalledWith('Your staff request is waiting for admin approval', {
      description: 'You can use the student features until it is approved.',
    });
    expect(toast.error).not.toHaveBeenCalled();
  });

  it('shows the page to an allowed role', async () => {
    api.saveAuthSession('tok', staff);
    render(<RoleGuard allow={['staff', 'admin']}>{page}</RoleGuard>);
    expect(await screen.findByText('Secret dashboard')).toBeInTheDocument();
    expect(replace).not.toHaveBeenCalled();
  });

  it('without allow, lets in any signed-in user', async () => {
    api.saveAuthSession('tok', student);
    render(<RoleGuard>{page}</RoleGuard>);
    expect(await screen.findByText('Secret dashboard')).toBeInTheDocument();
  });
});

describe('<SessionWatcher>', () => {
  let fetchMock: ReturnType<typeof vi.fn>;
  beforeEach(() => {
    fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    sessionStorage.clear();
  });

  it('does nothing when nobody is signed in', () => {
    const onReload = vi.fn();
    render(<SessionWatcher onReload={onReload} />);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(onReload).not.toHaveBeenCalled();
  });

  it('signs out and reloads when the token has expired, then explains why', async () => {
    api.saveAuthSession('old-token', student);
    fetchMock.mockResolvedValueOnce(jsonResponse({ detail: 'Authentication required' }, 401));
    const onReload = vi.fn();
    const { unmount } = render(<SessionWatcher onReload={onReload} />);
    await waitFor(() => expect(onReload).toHaveBeenCalled());
    expect(api.getStoredToken()).toBeNull();
    expect(api.getStoredUser()).toBeNull();
    unmount();

    // After the reload, the notice is shown once.
    render(<SessionWatcher onReload={onReload} />);
    expect(toast.info).toHaveBeenCalledWith('Your session expired', expect.anything());
  });

  it('picks up a role an admin approved and reloads', async () => {
    api.saveAuthSession('tok', { ...student, requested_role: 'staff' });
    fetchMock.mockResolvedValueOnce(jsonResponse({ ...student, role: 'staff', requested_role: null }));
    const onReload = vi.fn();
    render(<SessionWatcher onReload={onReload} />);
    await waitFor(() => expect(onReload).toHaveBeenCalled());
    expect(api.getStoredUser()?.role).toBe('staff');
    expect(api.getStoredToken()).toBe('tok');
  });

  it('updates details quietly when the role is unchanged', async () => {
    api.saveAuthSession('tok', student);
    fetchMock.mockResolvedValueOnce(jsonResponse({ ...student, full_name: 'Sokha C.' }));
    const onReload = vi.fn();
    render(<SessionWatcher onReload={onReload} />);
    await waitFor(() => expect(api.getStoredUser()?.full_name).toBe('Sokha C.'));
    expect(onReload).not.toHaveBeenCalled();
  });

  it('keeps the session when the backend is unreachable', async () => {
    api.saveAuthSession('tok', student);
    fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    const onReload = vi.fn();
    render(<SessionWatcher onReload={onReload} />);
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    expect(api.getStoredToken()).toBe('tok');
    expect(onReload).not.toHaveBeenCalled();
  });
});
