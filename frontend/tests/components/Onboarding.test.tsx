import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Onboarding } from '@/components/Onboarding';
import * as api from '@/services/api';
import { student } from '../fixtures';
import { routerMock } from '../router-mock';

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }));

describe('<Onboarding>', () => {
  it('saves field, level and skills, then opens high matches (UI-12)', async () => {
    api.saveAuthSession('tok', { ...student, email_verified: true });
    const update = vi.spyOn(api, 'updateUserProfile').mockImplementation(async data => ({ ...student, ...data, email_verified: true }));
    const user = userEvent.setup();
    render(<Onboarding />);

    await user.type(screen.getByLabelText('Field of study'), 'Computer Science');
    await user.click(screen.getByLabelText('University student (Year 1–4)'));
    await user.click(screen.getByRole('button', { name: 'Continue' }));

    await user.click(screen.getByRole('button', { name: 'Python' }));
    await user.type(screen.getByPlaceholderText('Type a skill and press Enter'), 'SQL{Enter}');
    await user.click(screen.getByRole('button', { name: 'Continue' }));

    expect(screen.getByText('Python, SQL')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'See my matches' }));

    expect(update).toHaveBeenCalledWith({ field_of_study: 'Computer Science', education_level: 'Undergraduate', skills: 'Python, SQL' });
    expect(routerMock.push).toHaveBeenCalledWith('/opportunities?match=high');
  });

  it('can be skipped (UI-13)', () => {
    api.saveAuthSession('tok', student);
    const update = vi.spyOn(api, 'updateUserProfile');
    render(<Onboarding />);
    expect(screen.getByRole('link', { name: 'Skip for now' })).toHaveAttribute('href', '/opportunities');
    expect(update).not.toHaveBeenCalled();
  });
});
