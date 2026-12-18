import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AddSourceModal } from '@/components/AddSourceModal';

const open = (onAddSource = vi.fn().mockResolvedValue(undefined), onClose = vi.fn()) => {
  render(<AddSourceModal isOpen onClose={onClose} onAddSource={onAddSource} />);
  return { onAddSource, onClose, user: userEvent.setup() };
};

describe('<AddSourceModal>', () => {
  it('sends the crawler settings and closes on success', async () => {
    const { onAddSource, onClose, user } = open();
    await user.type(screen.getByLabelText('Source Name *'), 'Example Jobs');
    await user.type(screen.getByLabelText('Feed or Listing Page URL *'), 'https://jobs.example/list');
    await user.selectOptions(screen.getByLabelText('How to read it'), 'jsonld');
    await user.type(screen.getByLabelText('Detail link pattern (optional)'), '^/job/');
    await user.clear(screen.getByLabelText('Max items per run'));
    await user.type(screen.getByLabelText('Max items per run'), '10');
    await user.click(screen.getByRole('button', { name: 'Add Source' }));
    expect(onAddSource).toHaveBeenCalledWith({
      name: 'Example Jobs', target_url: 'https://jobs.example/list', category: 'job', location_type: 'local',
      schedule_interval: 'Every 6 hours', schedule_mode: 'scheduled', parser: 'jsonld', detail_link_pattern: '^/job/', max_items: 10,
    });
    expect(onClose).toHaveBeenCalled();
  });

  // SR-10 (docs/testing/scheduled-retrieval-test-plan.md)
  it('can add a source that only runs when the admin clicks Retrieve', async () => {
    const { onAddSource, user } = open();
    await user.type(screen.getByLabelText('Source Name *'), 'Telegram channel');
    await user.type(screen.getByLabelText('Feed or Listing Page URL *'), 'https://t.example/s/x');
    await user.selectOptions(screen.getByLabelText('How often'), 'Daily');
    await user.click(screen.getByLabelText('Only when I click Retrieve'));
    expect(screen.queryByLabelText('How often')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Add Source' }));
    // The frequency is kept, so switching it to automatic later starts from the admin's choice.
    expect(onAddSource.mock.calls[0][0]).toMatchObject({ schedule_mode: 'manual', schedule_interval: 'Daily' });
  });

  it('hides the link pattern for feeds and never sends one', async () => {
    const { onAddSource, user } = open();
    await user.type(screen.getByLabelText('Source Name *'), 'Feed');
    await user.type(screen.getByLabelText('Feed or Listing Page URL *'), 'https://x.example/feed/');
    await user.selectOptions(screen.getByLabelText('How to read it'), 'rss');
    expect(screen.queryByLabelText('Detail link pattern (optional)')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Add Source' }));
    expect(onAddSource.mock.calls[0][0]).toMatchObject({ parser: 'rss', detail_link_pattern: null });
  });

  it('stays open and shows the server reason when saving fails', async () => {
    const onAddSource = vi.fn().mockRejectedValue(new Error('Detail link pattern is not a valid regular expression'));
    const { onClose, user } = open(onAddSource);
    await user.type(screen.getByLabelText('Source Name *'), 'Bad');
    await user.type(screen.getByLabelText('Feed or Listing Page URL *'), 'https://x.example/');
    await user.click(screen.getByRole('button', { name: 'Add Source' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('not a valid regular expression');
    expect(onClose).not.toHaveBeenCalled();
  });

  it('states what the crawler really does about robots.txt and pacing', () => {
    open();
    expect(screen.getByText(/robots\.txt/).closest('div')).toHaveTextContent('at least 2 seconds between requests');
  });
});
