import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RegisterForm } from '@/components/auth/RegisterForm';
import * as api from '@/services/api';
import { toast } from 'sonner';
import { routerMock } from '../router-mock';
import { student } from '../fixtures';

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }));

describe('<RegisterForm>', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.mocked(toast.success).mockReset();
    vi.mocked(toast.error).mockReset();
  });

  it('shows a validation error and skips API when required fields are empty', async () => {
    const regSpy = vi.spyOn(api, 'registerUser');
    render(<RegisterForm nextPath={null} onSwitch={vi.fn()} />);

    await userEvent.click(screen.getByRole('button', { name: 'Create account' }));

    expect(screen.getByRole('alert')).toHaveTextContent('Fill in your name, email and password.');
    expect(regSpy).not.toHaveBeenCalled();
  });

  it('explains that admin approval is required when choosing Teacher or Career staff', async () => {
    render(<RegisterForm nextPath={null} onSwitch={vi.fn()} />);

    await userEvent.click(screen.getByRole('radio', { name: /Teacher/i }));
    expect(screen.getByRole('note')).toHaveTextContent('Teacher accounts need admin approval.');

    await userEvent.click(screen.getByRole('radio', { name: /Career staff/i }));
    expect(screen.getByRole('note')).toHaveTextContent('Career staff accounts need admin approval.');
  });

  it('submits valid registration, signs in, and routes to verify-email onboarding', async () => {
    const regSpy = vi.spyOn(api, 'registerUser').mockResolvedValue({ ...student, email_verified: false, verification_sent: true });
    const loginSpy = vi.spyOn(api, 'loginUser').mockResolvedValue({ access_token: 'tok', token_type: 'bearer', user: student });

    render(<RegisterForm nextPath={null} onSwitch={vi.fn()} />);
    await userEvent.type(screen.getByLabelText('Full name'), 'Sokha Chan');
    await userEvent.type(screen.getByLabelText('Email'), 'sokha@opphub.kh');
    await userEvent.type(screen.getByLabelText('Password'), 'password123');
    await userEvent.click(screen.getByRole('button', { name: 'Create account' }));

    await waitFor(() => expect(regSpy).toHaveBeenCalledWith(expect.objectContaining({
      full_name: 'Sokha Chan',
      email: 'sokha@opphub.kh',
      password: 'password123',
      role: 'student',
    })));
    expect(loginSpy).toHaveBeenCalledWith('sokha@opphub.kh', 'password123');
    expect(routerMock.push).toHaveBeenCalledWith('/verify-email?next=%2Fonboarding');
  });

  // Known issue: RegisterForm hint/validation uses 6 characters while the backend enforces 8 (422).
  it.fails('requires at least 8 characters client-side to match the backend password rule', async () => {
    const regSpy = vi.spyOn(api, 'registerUser').mockResolvedValue({ ...student, email_verified: false, verification_sent: true });
    vi.spyOn(api, 'loginUser').mockResolvedValue({ access_token: 'tok', token_type: 'bearer', user: student });

    render(<RegisterForm nextPath={null} onSwitch={vi.fn()} />);
    expect(screen.getByText(/8 characters/i)).toBeInTheDocument();

    await userEvent.type(screen.getByLabelText('Full name'), 'Short Pass');
    await userEvent.type(screen.getByLabelText('Email'), 'short@opphub.kh');
    await userEvent.type(screen.getByLabelText('Password'), '1234567');
    await userEvent.click(screen.getByRole('button', { name: 'Create account' }));

    expect(regSpy).not.toHaveBeenCalled();
  });
});
