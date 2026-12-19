import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AlertSettingsModal } from '@/components/AlertSettingsModal';
import { toast } from 'sonner';

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }));

describe('<AlertSettingsModal>', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.mocked(toast.success).mockReset();
  });

  it('renders nothing when closed', () => {
    render(<AlertSettingsModal isOpen={false} onClose={vi.fn()} />);
    expect(screen.queryByText('Personalized Match & Alert Rules')).not.toBeInTheDocument();
  });

  it('renders cadence options and calls onClose when Cancel is clicked', async () => {
    const onClose = vi.fn();
    render(<AlertSettingsModal isOpen onClose={onClose} />);

    expect(screen.getByRole('button', { name: /instant/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /daily/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /weekly/i })).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  // Known issue: Save Alert Rules only fires a local toast and never calls the backend API.
  it.fails('persists alert preferences to the backend API when saved', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({}), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    const onClose = vi.fn();

    render(<AlertSettingsModal isOpen onClose={onClose} />);
    await userEvent.click(screen.getByRole('button', { name: /weekly/i }));
    await userEvent.click(screen.getByRole('button', { name: /save alert rules/i }));

    expect(fetchMock).toHaveBeenCalled();
  });

  // Known issue: Telegram notifications are enabled/checked by default even though only email alerts exist.
  it.fails('disables or marks unimplemented Telegram alerts as coming soon', () => {
    render(<AlertSettingsModal isOpen onClose={vi.fn()} />);
    const telegramCheckbox = screen.getByRole('checkbox', { name: /Telegram Bot Notifications/i });
    const hasComingSoon = screen.queryByText(/coming soon/i) !== null;
    expect(telegramCheckbox.hasAttribute('disabled') || hasComingSoon).toBe(true);
  });
});
