import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { OpportunityForm } from '@/components/OpportunityForm';
import * as api from '@/services/api';
import { makeOpportunity } from '../fixtures';

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }));

async function fillRequired(role: 'teacher' | 'staff') {
  await userEvent.type(screen.getByLabelText(/^Title/), 'Lab assistant');
  await userEvent.type(screen.getByLabelText(role === 'teacher' ? /Faculty or organization/ : /Employer or organization/), 'CADT');
  await userEvent.type(screen.getByLabelText(/^Description/), 'Help in the lab');
}

// UI-16: one post form for teacher and staff
describe('<OpportunityForm>', () => {
  beforeEach(() => vi.restoreAllMocks());

  it('uses each role’s default category', () => {
    const { unmount } = render(<OpportunityForm role="teacher" isOpen onClose={vi.fn()} />);
    expect(screen.getByLabelText('Category')).toHaveValue('school_work');
    unmount();
    render(<OpportunityForm role="staff" isOpen onClose={vi.fn()} />);
    expect(screen.getByLabelText('Category')).toHaveValue('job');
  });

  it('marks title, organization, description and deadline as required', () => {
    render(<OpportunityForm role="staff" isOpen onClose={vi.fn()} />);
    expect(screen.getByLabelText(/^Title/)).toBeRequired();
    expect(screen.getByLabelText(/Employer or organization/)).toBeRequired();
    expect(screen.getByLabelText(/^Description/)).toBeRequired();
    expect(screen.getByLabelText('Deadline *')).toBeRequired();
  });

  it('does not post without a deadline', async () => {
    const createSpy = vi.spyOn(api, 'createOpportunity');
    render(<OpportunityForm role="teacher" isOpen onClose={vi.fn()} />);
    await fillRequired('teacher');
    await userEvent.click(screen.getByRole('button', { name: 'Post opportunity' }));
    expect(screen.getByLabelText('Deadline *')).toBeInvalid();
    expect(createSpy).not.toHaveBeenCalled();
  });

  it('creates with the role’s source name and placeholder link', async () => {
    const created = makeOpportunity({ id: 42, title: 'Lab assistant' });
    const createSpy = vi.spyOn(api, 'createOpportunity').mockResolvedValue(created);
    const onCreated = vi.fn();
    const onClose = vi.fn();
    render(<OpportunityForm role="teacher" isOpen onClose={onClose} onCreated={onCreated} />);
    await fillRequired('teacher');
    await userEvent.type(screen.getByLabelText('Deadline *'), '2099-05-01');
    await userEvent.click(screen.getByRole('button', { name: 'Post opportunity' }));

    await waitFor(() => expect(onCreated).toHaveBeenCalledWith(created));
    expect(createSpy.mock.calls[0][0]).toMatchObject({
      title: 'Lab assistant',
      organization: 'CADT',
      category: 'school_work',
      source_name: 'Faculty Academic Bulletin',
      source_url: 'https://opphub.kh/academic-post',
      deadline: '2099-05-01T23:59:59',
    });
    expect(onClose).toHaveBeenCalled();
  });

  it('keeps the dialog open and explains a failed save', async () => {
    vi.spyOn(api, 'createOpportunity').mockRejectedValue(new Error('Server unavailable'));
    const onClose = vi.fn();
    render(<OpportunityForm role="staff" isOpen onClose={onClose} />);
    await fillRequired('staff');
    await userEvent.type(screen.getByLabelText('Deadline *'), '2099-05-01');
    await userEvent.click(screen.getByRole('button', { name: 'Post opportunity' }));

    expect(await screen.findByRole('alert')).toHaveTextContent("Couldn't post this opportunity. Server unavailable");
    expect(onClose).not.toHaveBeenCalled();
  });

  it('edits with PUT and hides our placeholder link', async () => {
    const existing = makeOpportunity({ id: 5, title: 'Old', source_url: 'https://opphub.kh/verified-post', deadline: '2099-01-10T23:59:59' });
    const updateSpy = vi.spyOn(api, 'updateOpportunity').mockResolvedValue({ ...existing, title: 'New' });
    const onUpdated = vi.fn();
    render(<OpportunityForm role="staff" isOpen editing={existing} onClose={vi.fn()} onUpdated={onUpdated} />);

    expect(screen.getByLabelText('Application link')).toHaveValue('');
    const title = screen.getByLabelText(/^Title/);
    await userEvent.clear(title);
    await userEvent.type(title, 'New');
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() => expect(onUpdated).toHaveBeenCalled());
    expect(updateSpy).toHaveBeenCalledWith(5, expect.objectContaining({ title: 'New', deadline: '2099-01-10T23:59:59' }));
  });
});
