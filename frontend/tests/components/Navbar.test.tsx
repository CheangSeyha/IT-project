import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Navbar } from '@/components/Navbar';
import * as api from '@/services/api';
import { student } from '../fixtures';
import type { User } from '@/types';

describe('<Navbar>', () => {
  it('renders route links to /, /applications, and /curated and toggles the mobile drawer', async () => {
    const setCurrentView = vi.fn();
    const user = userEvent.setup();

    render(<Navbar currentView="opportunities" setCurrentView={setCurrentView} bookmarkCount={3} />);

    // Desktop route links
    const catalogLinks = screen.getAllByRole('link', { name: /explore catalog/i });
    const trackerLinks = screen.getAllByRole('link', { name: /my applications/i });
    const curatedLinks = screen.getAllByRole('link', { name: /curated lists/i });

    expect(catalogLinks.some((el) => el.getAttribute('href') === '/')).toBe(true);
    expect(trackerLinks.some((el) => el.getAttribute('href') === '/applications')).toBe(true);
    expect(curatedLinks.some((el) => el.getAttribute('href') === '/curated')).toBe(true);

    const toggleBtn = screen.getByRole('button', { name: /toggle navigation menu/i });
    expect(toggleBtn).toHaveAttribute('aria-expanded', 'false');

    await user.click(toggleBtn);
    expect(toggleBtn).toHaveAttribute('aria-expanded', 'true');

    // Mobile drawer adds a second set of route links
    const expandedTrackerLinks = screen.getAllByRole('link', { name: /my applications/i });
    expect(expandedTrackerLinks).toHaveLength(2);
    expect(expandedTrackerLinks[1]).toHaveAttribute('href', '/applications');

    await user.click(expandedTrackerLinks[1]);
    expect(setCurrentView).toHaveBeenCalledWith('tracker');
    expect(toggleBtn).toHaveAttribute('aria-expanded', 'false');
  });

  it('displays signed-in user role, dashboard link, and Sign Out inside the mobile drawer', async () => {
    const staffUser: User = {
      ...student,
      id: 9,
      email: 'staff@opphub.kh',
      full_name: 'Bopha Chea',
      role: 'staff',
    };
    api.saveAuthSession('tok', staffUser);
    const user = userEvent.setup();

    render(<Navbar />);

    const toggleBtn = screen.getByRole('button', { name: /toggle navigation menu/i });
    await user.click(toggleBtn);

    expect(screen.getAllByText('Bopha Chea').length).toBeGreaterThanOrEqual(1);
    const staffLinks = screen.getAllByRole('link', { name: /staff/i });
    expect(staffLinks.some((el) => el.getAttribute('href') === '/staff')).toBe(true);

    const signOutButtons = screen.getAllByRole('button', { name: /sign out/i });
    expect(signOutButtons.length).toBeGreaterThanOrEqual(2);
    await user.click(signOutButtons[signOutButtons.length - 1]);
    expect(api.getStoredUser()).toBeNull();
    expect(toggleBtn).toHaveAttribute('aria-expanded', 'false');
  });
});
