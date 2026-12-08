import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { HeroSection } from '@/components/HeroSection';

const baseProps = {
  searchQuery: '',
  setSearchQuery: vi.fn(),
  selectedCategory: 'all' as const,
  setSelectedCategory: vi.fn(),
  locationScope: 'all' as const,
  setLocationScope: vi.fn(),
  totalCount: 42,
  language: 'en' as const,
  onSearchSubmit: vi.fn(),
};

describe('<HeroSection>', () => {
  it('renders the bespoke hero visual showcase image and switches chapters', async () => {
    const user = userEvent.setup();
    render(<HeroSection {...baseProps} />);

    const careerImg = screen.getByAltText(/young cambodian software engineers collaborating/i);
    expect(careerImg).toHaveAttribute('src', '/images/hero-cambodia-hub.png');
    expect(screen.getByText('Verified Tech Careers & Paid Internships')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Global Scholarships' }));
    const scholarshipImg = await screen.findByAltText(/cambodian graduate scholar smiling/i);
    expect(scholarshipImg).toHaveAttribute('src', '/images/hero-global-fellowships.png');
    expect(await screen.findByText('Fully Funded Global Fellowships')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'AI Bootcamps' }));
    const bootcampImg = await screen.findByAltText(/cambodian tech students collaborating/i);
    expect(bootcampImg).toHaveAttribute('src', '/images/hero-ai-bootcamp.png');
    expect(await screen.findByText('AI Bootcamps & Campus Upskilling')).toBeInTheDocument();
  });

  it('toggles showcase reel play/pause state', async () => {
    const user = userEvent.setup();
    render(<HeroSection {...baseProps} />);

    const pauseBtn = screen.getByRole('button', { name: 'Pause showcase reel' });
    await user.click(pauseBtn);
    expect(screen.getByRole('button', { name: 'Play showcase reel' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Play showcase reel' }));
    expect(screen.getByRole('button', { name: 'Pause showcase reel' })).toBeInTheDocument();
  });

  it('changes location scope via CustomSelect and keeps searchbox accessible', async () => {
    const user = userEvent.setup();
    const setLocationScope = vi.fn();
    const setSearchQuery = vi.fn();
    render(
      <HeroSection
        {...baseProps}
        setLocationScope={setLocationScope}
        setSearchQuery={setSearchQuery}
      />
    );

    const searchbox = screen.getByRole('searchbox', { name: 'Search opportunities' });
    await user.type(searchbox, 'python');
    expect(setSearchQuery).toHaveBeenCalled();

    await user.click(screen.getByRole('combobox', { name: 'Location scope' }));
    await user.click(await screen.findByRole('option', { name: 'Cambodia (Local)' }));
    expect(setLocationScope).toHaveBeenCalledWith('local');
  });
});
