import { describe, it, expect, vi, beforeAll } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { OpportunityTracksSection } from '@/components/OpportunityTracksSection';

beforeAll(() => {
  if (typeof window !== 'undefined' && !('IntersectionObserver' in window)) {
    class MockIntersectionObserver implements IntersectionObserver {
      readonly root = null;
      readonly rootMargin = '';
      readonly thresholds: ReadonlyArray<number> = [];
      disconnect() {}
      observe() {}
      takeRecords(): IntersectionObserverEntry[] {
        return [];
      }
      unobserve() {}
    }
    vi.stubGlobal('IntersectionObserver', MockIntersectionObserver);
  }
});

describe('<OpportunityTracksSection>', () => {
  it('renders all 5 opportunity tracks with live counts and companion workspace links', async () => {
    const onSelectCategory = vi.fn();
    const user = userEvent.setup();

    render(
      <OpportunityTracksSection
        categoryCounts={{ job: 12, scholarship: 7, internship: 5, upskilling: 4, school_work: 3 }}
        onSelectCategory={onSelectCategory}
      />
    );

    expect(screen.getByRole('heading', { name: /jobs & career roles/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /global & ministry scholarships/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /student internships/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /upskilling & bootcamps/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /school work & research/i })).toBeInTheDocument();

    expect(screen.getByText('12 live')).toBeInTheDocument();
    expect(screen.getByText('7 live')).toBeInTheDocument();
    expect(screen.getByText('5 live')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /filter scholarships/i }));
    expect(onSelectCategory).toHaveBeenCalledWith('scholarship');

    expect(screen.getByRole('link', { name: /my applications tracker/i })).toHaveAttribute('href', '/applications');
    expect(screen.getByRole('link', { name: /curated faculty lists/i })).toHaveAttribute('href', '/curated');
  });

  it('renders Khmer labels when language="km"', () => {
    render(
      <OpportunityTracksSection
        language="km"
        categoryCounts={{ job: 8 }}
      />
    );

    expect(screen.getByText('8 ឱកាស')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /ការងារ និងអាជីពបច្ចេកវិទ្យា/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /កម្មវិធីតាមដានការដាក់ពាក្យ/i })).toHaveAttribute('href', '/applications');
    expect(screen.getByRole('link', { name: /កម្រងឱកាសពីគ្រូ & មន្ត្រីការងារ/i })).toHaveAttribute('href', '/curated');
  });
});
