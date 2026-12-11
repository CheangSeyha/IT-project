import { describe, it, expect } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Navbar } from '@/components/Navbar';
import * as api from '@/services/api';
import { student } from '../fixtures';
import { routerMock } from '../router-mock';
import type { User } from '@/types';

const signIn = (overrides: Partial<User>) => api.saveAuthSession('tok', { ...student, ...overrides });
const mainNav = () => screen.getAllByRole('navigation', { name: 'Main' })[0];

describe('<Navbar>', () => {
  it('shows visitors Explore, Curated lists, Sign in and Create account (UI-05)', async () => {
    const user = userEvent.setup();
    render(<Navbar />);
    const nav = within(mainNav());
    expect(nav.getByRole('link', { name: 'Explore' })).toHaveAttribute('href', '/opportunities');
    expect(nav.getByRole('link', { name: 'Curated lists' })).toHaveAttribute('href', '/curated');
    expect(nav.queryByRole('link', { name: /my applications/i })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/login');
    expect(screen.getByRole('link', { name: 'Create account' })).toHaveAttribute('href', '/login?mode=register&role=student');

    const toggle = screen.getByRole('button', { name: /toggle navigation menu/i });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await user.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getAllByRole('link', { name: 'Explore' })).toHaveLength(2);
  });

  it('shows students My applications with the saved count (UI-06)', () => {
    signIn({ role: 'student' });
    render(<Navbar bookmarkCount={3} />);
    const link = within(mainNav()).getByRole('link', { name: /my applications/i });
    expect(link).toHaveAttribute('href', '/applications');
    expect(link).toHaveTextContent('3');
  });

  it('shows staff My postings, Analytics and Post opportunity, not My applications (UI-07)', () => {
    signIn({ role: 'staff', full_name: 'Bopha Chea' });
    render(<Navbar />);
    const nav = within(mainNav());
    expect(nav.getByRole('link', { name: 'My postings' })).toHaveAttribute('href', '/staff');
    expect(nav.getByRole('link', { name: 'Analytics' })).toHaveAttribute('href', '/staff?tab=analytics');
    expect(nav.queryByRole('link', { name: /my applications/i })).not.toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: /post opportunity/i })[0]).toHaveAttribute('href', '/staff?new=1');
    expect(screen.getAllByText('Bopha Chea').length).toBeGreaterThanOrEqual(1);
  });

  it('shows teachers My postings and Curated lists', () => {
    signIn({ role: 'teacher' });
    render(<Navbar />);
    const nav = within(mainNav());
    expect(nav.getByRole('link', { name: 'My postings' })).toHaveAttribute('href', '/teacher');
    expect(nav.getByRole('link', { name: 'Curated lists' })).toBeInTheDocument();
  });

  it('marks a pending role request next to the name (UI-08)', () => {
    signIn({ role: 'student', requested_role: 'teacher' });
    render(<Navbar />);
    expect(screen.getAllByText(/teacher pending/i).length).toBeGreaterThanOrEqual(1);
  });

  it('signs out and goes home (UI-09)', async () => {
    signIn({ role: 'staff' });
    const user = userEvent.setup();
    render(<Navbar />);
    await user.click(screen.getByTitle('Sign Out'));
    expect(api.getStoredUser()).toBeNull();
    expect(routerMock.push).toHaveBeenCalledWith('/');
  });
});
