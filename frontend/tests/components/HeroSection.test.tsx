import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { HeroSection } from '@/components/HeroSection';
import { routerMock } from '../router-mock';
import { makeOpportunity } from '../fixtures';

describe('<HeroSection>', () => {
  it('opens the catalogue with the search text (UI-10)', async () => {
    const user = userEvent.setup();
    render(<HeroSection />);
    await user.type(screen.getByRole('searchbox', { name: 'Search opportunities' }), 'data analyst{Enter}');
    expect(routerMock.push).toHaveBeenCalledWith('/opportunities?q=data+analyst');
  });

  it('offers a student account to visitors and the catalogue to signed-in users', () => {
    const { unmount } = render(<HeroSection />);
    expect(screen.getByRole('link', { name: /create a free student account/i })).toHaveAttribute(
      'href',
      '/login?mode=register&role=student'
    );
    unmount();
    render(<HeroSection signedIn />);
    expect(screen.queryByRole('link', { name: /create a free student account/i })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: /browse all opportunities/i })).toHaveAttribute('href', '/opportunities');
  });

  it('shows real listings closing soon as tickets with days left', () => {
    const deadline = new Date(Date.now() + 3 * 86400000).toISOString();
    render(<HeroSection closingSoon={[makeOpportunity({ id: 7, title: 'Data Intern', deadline })]} />);
    expect(screen.getByRole('link', { name: /data intern/i })).toHaveAttribute('href', '/opportunities/7');
    expect(screen.getByText('days left')).toBeInTheDocument();
  });
});
