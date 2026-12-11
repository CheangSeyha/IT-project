import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { PostingsWorkspace } from '@/components/PostingsWorkspace';
import * as api from '@/services/api';
import { routerMock } from '../router-mock';
import { makeOpportunity } from '../fixtures';

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }));

const tab = { id: 'analytics', label: 'Analytics', render: () => <p>analytics panel</p> };
const renderWorkspace = () =>
  render(<PostingsWorkspace role="staff" title="My postings" description="d" extraTab={tab} />);

// UI-15: teacher/staff see only their own postings, with edit and a confirmed delete
describe('<PostingsWorkspace>', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    routerMock.pathname = '/staff';
  });

  it('lists only the postings from /opportunities/mine', async () => {
    const mine = vi.spyOn(api, 'fetchMyOpportunities').mockResolvedValue([makeOpportunity({ id: 3, title: 'Mine only' })]);
    renderWorkspace();
    expect(await screen.findByText('Mine only')).toBeInTheDocument();
    expect(mine).toHaveBeenCalledTimes(1);
  });

  it('asks before deleting, then removes the row', async () => {
    vi.spyOn(api, 'fetchMyOpportunities').mockResolvedValue([makeOpportunity({ id: 3, title: 'Mine only' })]);
    const del = vi.spyOn(api, 'deleteOpportunity').mockResolvedValue();
    renderWorkspace();
    await userEvent.click(await screen.findByRole('button', { name: /delete/i }));
    expect(del).not.toHaveBeenCalled();
    const dialog = screen.getByRole('alertdialog', { name: 'Delete this posting?' });
    await userEvent.click(within(dialog).getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(screen.queryByText('Mine only')).not.toBeInTheDocument());
    expect(del).toHaveBeenCalledWith(3);
  });

  it('keeps the row when the delete fails', async () => {
    vi.spyOn(api, 'fetchMyOpportunities').mockResolvedValue([makeOpportunity({ id: 3, title: 'Mine only' })]);
    vi.spyOn(api, 'deleteOpportunity').mockRejectedValue(new Error('nope'));
    renderWorkspace();
    await userEvent.click(await screen.findByRole('button', { name: /delete/i }));
    await userEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(screen.getByRole('alertdialog')).toBeInTheDocument());
    expect(screen.getAllByText('Mine only').length).toBeGreaterThan(0);
  });

  it('opens the form in edit mode from a row', async () => {
    vi.spyOn(api, 'fetchMyOpportunities').mockResolvedValue([makeOpportunity({ id: 3, title: 'Mine only' })]);
    renderWorkspace();
    await userEvent.click(await screen.findByRole('button', { name: /edit/i }));
    expect(screen.getByRole('dialog', { name: 'Edit opportunity' })).toBeInTheDocument();
    expect(screen.getByDisplayValue('Mine only')).toBeInTheDocument();
  });

  it('opens the post form from ?new=1 and removes it from the URL', async () => {
    vi.spyOn(api, 'fetchMyOpportunities').mockResolvedValue([]);
    routerMock.search = 'new=1';
    renderWorkspace();
    expect(await screen.findByRole('dialog', { name: 'Post opportunity' })).toBeInTheDocument();
    expect(routerMock.replace).toHaveBeenCalledWith('/staff', { scroll: false });
  });

  it('shows the role tab from ?tab=', async () => {
    vi.spyOn(api, 'fetchMyOpportunities').mockResolvedValue([]);
    routerMock.search = 'tab=analytics';
    renderWorkspace();
    expect(screen.getByText('analytics panel')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /analytics/i })).toHaveAttribute('aria-selected', 'true');
  });
});
