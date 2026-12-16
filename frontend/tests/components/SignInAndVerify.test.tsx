import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { toast } from 'sonner';
import { SignInForm } from '@/components/auth/SignInForm';
import { roleHome } from '@/components/auth/destinations';
import { VerifyEmailBanner } from '@/components/VerifyEmailBanner';
import * as api from '@/services/api';
import { routerMock } from '../router-mock';
import { student } from '../fixtures';

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }));

describe('roleHome', () => {
  it('maps each role to its expected home route', () => {
    expect(roleHome({ role: 'admin' })).toBe('/admin');
    expect(roleHome({ role: 'staff' })).toBe('/staff');
    expect(roleHome({ role: 'teacher' })).toBe('/teacher');
    expect(roleHome({ role: 'student' })).toBe('/opportunities');
    expect(roleHome({ role: 'public' })).toBe('/opportunities');
  });
});

describe('<SignInForm>', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.mocked(toast.success).mockReset();
    vi.mocked(toast.error).mockReset();
  });

  it('shows a validation alert and skips API when email or password is empty', async () => {
    const loginSpy = vi.spyOn(api, 'loginUser');
    render(<SignInForm nextPath={null} onSwitch={vi.fn()} />);

    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(screen.getByRole('alert')).toHaveTextContent('Enter your email and password.');
    expect(loginSpy).not.toHaveBeenCalled();
  });

  it('signs in a verified student and navigates to /opportunities or nextPath', async () => {
    const verifiedStudent = { ...student, email_verified: true };
    const loginSpy = vi.spyOn(api, 'loginUser').mockResolvedValue({
      access_token: 'tok',
      token_type: 'bearer',
      user: verifiedStudent,
    });

    const { rerender } = render(<SignInForm nextPath={null} onSwitch={vi.fn()} />);
    await userEvent.type(screen.getByLabelText('Email'), 'student@opphub.kh');
    await userEvent.type(screen.getByLabelText('Password'), 'password123');
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));

    await waitFor(() => expect(loginSpy).toHaveBeenCalledWith('student@opphub.kh', 'password123'));
    expect(toast.success).toHaveBeenCalled();
    expect(routerMock.push).toHaveBeenCalledWith('/opportunities');

    routerMock.push.mockReset();
    rerender(<SignInForm nextPath="/profile" onSwitch={vi.fn()} />);
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));

    await waitFor(() => expect(routerMock.push).toHaveBeenCalledWith('/profile'));
  });

  it.each([
    ['teacher', '/teacher'],
    ['staff', '/staff'],
    ['admin', '/admin'],
  ] as const)('routes verified %s users to %s', async (role, expectedPath) => {
    vi.spyOn(api, 'loginUser').mockResolvedValue({
      access_token: 'tok',
      token_type: 'bearer',
      user: { ...student, role, email_verified: true },
    });

    render(<SignInForm nextPath={null} onSwitch={vi.fn()} />);
    await userEvent.type(screen.getByLabelText('Email'), `${role}@opphub.kh`);
    await userEvent.type(screen.getByLabelText('Password'), 'password123');
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));

    await waitFor(() => expect(routerMock.push).toHaveBeenCalledWith(expectedPath));
  });

  it('routes unverified users to /verify-email with encoded next path', async () => {
    vi.spyOn(api, 'loginUser').mockResolvedValue({
      access_token: 'tok',
      token_type: 'bearer',
      user: { ...student, email_verified: false },
    });

    render(<SignInForm nextPath={null} onSwitch={vi.fn()} />);
    await userEvent.type(screen.getByLabelText('Email'), 'student@opphub.kh');
    await userEvent.type(screen.getByLabelText('Password'), 'password123');
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));

    await waitFor(() =>
      expect(routerMock.push).toHaveBeenCalledWith('/verify-email?next=%2Fopportunities'),
    );
  });

  it('displays an error alert when login fails', async () => {
    vi.spyOn(api, 'loginUser').mockRejectedValueOnce(new Error('401'));

    render(<SignInForm nextPath={null} onSwitch={vi.fn()} />);
    await userEvent.type(screen.getByLabelText('Email'), 'wrong@opphub.kh');
    await userEvent.type(screen.getByLabelText('Password'), 'wrongpass');
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid email or password');
  });

  it('calls onSwitch when clicking Create an account', async () => {
    const onSwitch = vi.fn();
    render(<SignInForm nextPath={null} onSwitch={onSwitch} />);

    await userEvent.click(screen.getByRole('button', { name: 'Create an account' }));
    expect(onSwitch).toHaveBeenCalledTimes(1);
  });
});

describe('<VerifyEmailBanner>', () => {
  it('renders nothing when no user is stored', () => {
    routerMock.pathname = '/opportunities';
    const { container } = render(<VerifyEmailBanner />);
    expect(container).toBeEmptyDOMElement();
  });

  it('renders nothing when stored user is already verified', () => {
    routerMock.pathname = '/opportunities';
    localStorage.setItem('opphub_user', JSON.stringify({ ...student, email_verified: true }));
    const { container } = render(<VerifyEmailBanner />);
    expect(container).toBeEmptyDOMElement();
  });

  it('renders verification status banner with link when user is unverified on /opportunities', async () => {
    routerMock.pathname = '/opportunities';
    localStorage.setItem('opphub_user', JSON.stringify({ ...student, email_verified: false }));
    render(<VerifyEmailBanner />);

    const status = await screen.findByRole('status');
    expect(status).toBeInTheDocument();
    const link = screen.getByRole('link', { name: 'Verify now' });
    expect(link).toHaveAttribute('href', '/verify-email');
  });

  it.each(['/verify-email', '/login', '/signin'])('hides banner on %s even when user is unverified', (path) => {
    routerMock.pathname = path;
    localStorage.setItem('opphub_user', JSON.stringify({ ...student, email_verified: false }));
    const { container } = render(<VerifyEmailBanner />);
    expect(container).toBeEmptyDOMElement();
  });
});
