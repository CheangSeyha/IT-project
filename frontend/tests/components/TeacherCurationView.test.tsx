import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { TeacherCurationView } from '@/components/TeacherCurationView';
import * as api from '@/services/api';
import { makeOpportunity } from '../fixtures';

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }));

describe('<TeacherCurationView>', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('shows read-only empty state without a New list button for students/visitors', async () => {
    vi.spyOn(api, 'fetchCuratedCollections').mockResolvedValue([]);

    render(<TeacherCurationView opportunities={[]} onSelect={vi.fn()} canCreate={false} />);

    expect(await screen.findByText('No curated lists yet')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /new list/i })).not.toBeInTheDocument();
  });

  it('lets a teacher create a curated list after selecting at least one opportunity', async () => {
    const opp = makeOpportunity({ id: 10, title: 'Data Science Fellowship' });
    vi.spyOn(api, 'fetchCuratedCollections').mockResolvedValue([]);
    const createSpy = vi.spyOn(api, 'createCuratedCollection').mockResolvedValue({
      id: 42,
      title: 'Year 4 AI Track',
      author: 'Teacher / Faculty',
      targetGroup: 'Year 4 CS',
      description: 'Apply before finals',
      opportunityIds: [10],
      createdAt: 'Just now',
    });

    render(<TeacherCurationView opportunities={[opp]} onSelect={vi.fn()} canCreate />);

    await userEvent.click(await screen.findByRole('button', { name: /new list/i }));
    const publishBtn = screen.getByRole('button', { name: /publish collection/i });
    expect(publishBtn).toBeDisabled();

    await userEvent.type(screen.getByPlaceholderText(/Recommended Graduate Fellowships/i), 'Year 4 AI Track');
    await userEvent.type(screen.getByPlaceholderText(/Year 4 CS Seniors/i), 'Year 4 CS');
    await userEvent.type(screen.getByPlaceholderText(/Special instructions/i), 'Apply before finals');
    await userEvent.click(screen.getByRole('checkbox'));

    expect(publishBtn).toBeEnabled();
    await userEvent.click(publishBtn);

    await waitFor(() => expect(createSpy).toHaveBeenCalledWith({
      title: 'Year 4 AI Track',
      target_group: 'Year 4 CS',
      description: 'Apply before finals',
      opportunity_ids: [10],
    }));
    expect(await screen.findByText('Year 4 AI Track')).toBeInTheDocument();
    expect(screen.getByText('Data Science Fellowship')).toBeInTheDocument();
  });

  it('shows a closed/removed message when curated opportunity IDs are missing', async () => {
    vi.spyOn(api, 'fetchCuratedCollections').mockResolvedValue([
      {
        id: 7,
        title: 'Old Cohort List',
        author: 'Faculty',
        targetGroup: 'Class of 2025',
        description: '',
        opportunityIds: [999],
        createdAt: 'Recent',
      },
    ]);

    render(<TeacherCurationView opportunities={[makeOpportunity({ id: 1 })]} onSelect={vi.fn()} canCreate={false} />);

    expect(await screen.findByText('Old Cohort List')).toBeInTheDocument();
    expect(screen.getByText('The listings in this list have closed or been removed.')).toBeInTheDocument();
  });

  // Known gap: backend DELETE /tracking/curated/{id} exists, but TeacherCurationView has no delete action.
  it.fails('lets a teacher delete a curated list they created', async () => {
    vi.spyOn(api, 'fetchCuratedCollections').mockResolvedValue([
      {
        id: 8,
        title: 'Removable List',
        author: 'Faculty',
        targetGroup: 'Year 3',
        description: '',
        opportunityIds: [1],
        createdAt: 'Recent',
      },
    ]);

    render(<TeacherCurationView opportunities={[makeOpportunity({ id: 1 })]} onSelect={vi.fn()} canCreate />);
    await screen.findByText('Removable List');

    expect(screen.getByRole('button', { name: /delete/i })).toBeInTheDocument();
  });
});
