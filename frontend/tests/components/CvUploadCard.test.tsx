// US-17 (docs/testing/student-verify-cv-test-plan.md): the student ticks which CV skills to add.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { CvUploadCard } from '@/components/CvUploadCard';
import * as api from '@/services/api';
import type { User } from '@/types';
import { student } from '../fixtures';

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }));

const verified: User = { ...student, email_verified: true, skills: 'sql' };
const pdf = () => new File(['%PDF-1.4 fake'], 'my-cv.pdf', { type: 'application/pdf' });

beforeEach(() => {
  vi.restoreAllMocks();
});

describe('<CvUploadCard>', () => {
  it('pre-ticks only new skills and adds the ticked ones without duplicates', async () => {
    vi.spyOn(api, 'uploadCv').mockResolvedValue({
      cv_filename: 'my-cv.pdf', cv_uploaded_at: '2026-12-09T10:00:00', pages: 1,
      suggested_skills: ['Python', 'SQL'], new_skills: ['Python'],
    });
    const update = vi.spyOn(api, 'updateUserProfile').mockImplementation(async p => ({ ...verified, ...p }));
    const onUserChange = vi.fn();
    render(<CvUploadCard user={verified} onUserChange={onUserChange} />);

    await userEvent.upload(screen.getByLabelText(/upload your cv/i), pdf());

    const python = await screen.findByRole('checkbox', { name: 'Python' });
    const sql = screen.getByRole('checkbox', { name: 'SQL' });
    expect(python).toBeChecked();
    expect(sql).not.toBeChecked();  // already on the profile as "sql"

    await userEvent.click(sql);  // ticking it anyway must not duplicate it
    await userEvent.click(screen.getByRole('button', { name: /add selected/i }));

    expect(update).toHaveBeenCalledWith({ skills: 'sql, Python' });
    expect(onUserChange).toHaveBeenLastCalledWith(expect.objectContaining({ skills: 'sql, Python' }));
  });

  it('shows the server message for a bad file', async () => {
    vi.spyOn(api, 'uploadCv').mockRejectedValue(new Error('We found no text in this PDF.'));
    render(<CvUploadCard user={verified} onUserChange={vi.fn()} />);
    await userEvent.upload(screen.getByLabelText(/upload your cv/i), pdf());
    expect(await screen.findByRole('alert')).toHaveTextContent('We found no text in this PDF.');
  });

  it('removes the CV but keeps profile skills', async () => {
    const remove = vi.spyOn(api, 'removeCv').mockResolvedValue();
    const onUserChange = vi.fn();
    const withCv = { ...verified, cv_filename: 'old.pdf', cv_uploaded_at: '2026-12-01T00:00:00', cv_skills: 'Docker' };
    render(<CvUploadCard user={withCv} onUserChange={onUserChange} />);

    expect(screen.getByText('old.pdf')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /remove cv/i }));
    expect(remove).toHaveBeenCalled();
    expect(onUserChange).toHaveBeenCalledWith(
      expect.objectContaining({ cv_filename: null, cv_skills: null, skills: 'sql' }),
    );
  });

  it('asks unverified users to verify first', () => {
    render(<CvUploadCard user={{ ...verified, email_verified: false }} onUserChange={vi.fn()} />);
    expect(screen.queryByLabelText(/upload your cv/i)).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: /verify your email/i })).toHaveAttribute('href', '/verify-email');
  });
});
