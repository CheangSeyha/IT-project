import { describe, it, expect, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { GlobalLocalShowcaseSection } from '@/components/GlobalLocalShowcaseSection';
import { CAMBODIA_PARTNERS } from '@/components/CambodiaPartnerSlider';

describe('<GlobalLocalShowcaseSection>', () => {
  it('renders the Local (Cambodia) perspective by default and triggers onExploreScope("local")', async () => {
    const onExploreScope = vi.fn();
    const user = userEvent.setup();

    render(<GlobalLocalShowcaseSection onExploreScope={onExploreScope} />);

    expect(
      screen.getByRole('heading', { name: /one platform\. careers in cambodia & opportunities abroad/i })
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: /launch high-impact tech & corporate careers in cambodia/i })
    ).toBeInTheDocument();

    const localImg = screen.getByAltText(/young cambodian professionals collaborating/i);
    expect(localImg).toHaveAttribute('src', '/images/career-local-cambodia.svg');

    await user.click(screen.getByRole('button', { name: /explore cambodia opportunities/i }));
    expect(onExploreScope).toHaveBeenCalledWith('local');
  });

  it('switches to the Abroad perspective via the tab and preview thumbnail and triggers onExploreScope("international")', async () => {
    const onExploreScope = vi.fn();
    const user = userEvent.setup();

    render(<GlobalLocalShowcaseSection onExploreScope={onExploreScope} />);

    await user.click(screen.getByRole('tab', { name: /abroad & global/i }));

    expect(
      await screen.findByRole('heading', {
        name: /unlock fully funded scholarships & remote global roles/i,
      })
    ).toBeInTheDocument();
    const abroadImg = await screen.findByAltText(/cambodian graduate collaborating with an international team/i);
    expect(abroadImg).toHaveAttribute('src', '/images/career-abroad-global.svg');

    await user.click(screen.getByRole('button', { name: /explore abroad opportunities/i }));
    expect(onExploreScope).toHaveBeenCalledWith('international');

    // Flip back to Cambodia using the opposite-perspective preview switcher button
    await user.click(screen.getByRole('button', { name: /switch to cambodia/i }));
    expect(
      await screen.findByRole('heading', {
        name: /launch high-impact tech & corporate careers in cambodia/i,
      })
    ).toBeInTheDocument();
  });

  it('renders all 12 collaborating Cambodian company logos without a pause/play toggle button', () => {
    render(<GlobalLocalShowcaseSection />);

    const partnerList = screen.getByRole('list');
    const listItems = within(partnerList).getAllByRole('listitem');
    expect(listItems).toHaveLength(12);

    for (const partner of CAMBODIA_PARTNERS) {
      const logo = within(partnerList).getByAltText(partner.name);
      expect(logo).toHaveAttribute('src', partner.logo);
    }

    expect(
      screen.queryByRole('button', { name: /pause company slider|resume company slider/i })
    ).not.toBeInTheDocument();
  });

  it('renders Khmer copy when language="km"', () => {
    render(<GlobalLocalShowcaseSection language="km" />);

    expect(
      screen.getByRole('heading', { name: /វេទិកាតែមួយ៖ អាជីពនៅកម្ពុជា និងឱកាសនៅក្រៅប្រទេស/i })
    ).toBeInTheDocument();
    expect(screen.getByText('ក្រុមហ៊ុនដៃគូសហការនៅកម្ពុជា')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /ស្វែងរកឱកាសនៅកម្ពុជា/i })
    ).toBeInTheDocument();
  });
});
