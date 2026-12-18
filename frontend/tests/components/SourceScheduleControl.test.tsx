// Scheduled or manual retrieval per source (docs/testing/scheduled-retrieval-test-plan.md).
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SourceScheduleControl } from '@/components/SourceScheduleControl';
import { nextRunText, parseServerDate } from '@/lib/schedule';
import type { ScraperSource } from '@/types';

const source = (over: Partial<ScraperSource> = {}): ScraperSource => ({
  id: 7, name: 'Opportunity Desk', target_url: 'https://x.example/feed', source_type: 'web_rss', platform_name: 'Web',
  category: 'scholarship', location_type: 'international', schedule_interval: 'Daily', schedule_mode: 'scheduled',
  next_run_at: null, status: 'active', items_scraped_total: 0, parser: 'rss', detail_link_pattern: null, max_items: 20,
  runs: 0, success_rate: null, ...over,
});

describe('<SourceScheduleControl>', () => {
  it('switches a scheduled source to manual without losing its frequency', async () => {
    const onChange = vi.fn().mockResolvedValue(undefined);
    render(<SourceScheduleControl source={source()} onChange={onChange} />);
    const select = screen.getByLabelText('How Opportunity Desk is retrieved');
    expect(select).toHaveValue('Daily');
    await userEvent.selectOptions(select, 'manual');
    expect(onChange).toHaveBeenCalledWith({ schedule_mode: 'manual' });
  });

  it('turns a manual source automatic with the chosen frequency', async () => {
    const onChange = vi.fn().mockResolvedValue(undefined);
    render(<SourceScheduleControl source={source({ schedule_mode: 'manual', schedule_interval: 'Manual Only' })} onChange={onChange} />);
    expect(screen.getByLabelText('How Opportunity Desk is retrieved')).toHaveValue('manual');
    expect(screen.getByText('Runs when you click Retrieve')).toBeInTheDocument();
    await userEvent.selectOptions(screen.getByLabelText('How Opportunity Desk is retrieved'), 'Every 12 hours');
    expect(onChange).toHaveBeenCalledWith({ schedule_mode: 'scheduled', schedule_interval: 'Every 12 hours' });
  });

  it('keeps an unusual frequency visible and says when the scheduler cannot run it', () => {
    const { rerender } = render(
      <SourceScheduleControl source={source({ schedule_interval: 'Every 2 days' })} onChange={vi.fn()} schedulerOn={false} />
    );
    expect(screen.getByLabelText('How Opportunity Desk is retrieved')).toHaveValue('Every 2 days');
    expect(screen.getByText('Scheduler is off on this server')).toBeInTheDocument();
    rerender(<SourceScheduleControl source={source({ status: 'paused' })} onChange={vi.fn()} />);
    expect(screen.getByText('Paused: not running')).toBeInTheDocument();
  });
});

describe('next run text', () => {
  const now = new Date('2026-12-19T08:00:00Z');
  it('reads server times as UTC and says when the next run is', () => {
    expect(parseServerDate('2026-12-19T08:00:00').toISOString()).toBe('2026-12-19T08:00:00.000Z');
    expect(nextRunText(null, now)).toBeNull();
    expect(nextRunText('2026-12-19T08:00:30', now)?.en).toBe('soon');
    expect(nextRunText('2026-12-19T08:25:00', now)?.en).toBe('in 25 min');
    expect(nextRunText('2026-12-19T14:00:00', now)?.en).toBe('in 6 h');
    expect(nextRunText('2026-12-26T08:00:00', now)?.en).toBe('in 7 days');
  });
});
