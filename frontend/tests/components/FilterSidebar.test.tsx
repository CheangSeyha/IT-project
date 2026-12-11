import { describe, it, expect, vi } from 'vitest';
import { useState } from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { FilterSidebar } from '@/components/FilterSidebar';
import type { FilterState } from '@/types';
import { emptyFilters } from '../fixtures';

// Real state holder so we can read the filters after each click.
function Harness({ onChange, onReset, canMatch }: { onChange: (f: FilterState) => void; onReset: () => void; canMatch: boolean }) {
  const [filters, setFilters] = useState(emptyFilters());
  onChange(filters);
  return <FilterSidebar filters={filters} setFilters={setFilters} onReset={onReset} canMatch={canMatch} />;
}

// canMatch: a signed-in student with a profile (match scores exist).
const setup = ({ canMatch = true } = {}) => {
  let latest = emptyFilters();
  const onReset = vi.fn();
  render(<Harness onChange={(f) => (latest = f)} onReset={onReset} canMatch={canMatch} />);
  return { get filters() { return latest; }, onReset, user: userEvent.setup() };
};

describe('<FilterSidebar>', () => {
  it('switches Local / Overseas / All scope', async () => {
    const s = setup();
    await s.user.click(screen.getByRole('button', { name: 'Local' }));
    expect(s.filters.locationType).toBe('local');
    await s.user.click(screen.getByRole('button', { name: 'Overseas' }));
    expect(s.filters.locationType).toBe('international');
    await s.user.click(screen.getByRole('button', { name: 'All' }));
    expect(s.filters.locationType).toBe('all');
  });

  it('selects and clears province and country', async () => {
    const s = setup();
    await s.user.click(screen.getByRole('combobox', { name: 'Cambodia Province / City' }));
    await s.user.click(await screen.findByRole('option', { name: 'Siem Reap' }));
    expect(s.filters.provinceCity).toBe('Siem Reap');

    await s.user.click(screen.getByRole('button', { name: 'Clear province' }));
    expect(s.filters.provinceCity).toBe('');

    await s.user.click(screen.getByRole('combobox', { name: 'Overseas Host & Visa' }));
    await s.user.click(await screen.findByRole('option', { name: 'Japan (MEXT)' }));
    expect(s.filters.country).toBe('Japan');

    await s.user.click(screen.getByRole('button', { name: 'Clear country' }));
    expect(s.filters.country).toBe('');
  });

  it('selects a delivery format', async () => {
    const s = setup();
    await s.user.click(screen.getByLabelText('100% Remote'));
    expect(s.filters.workFormat).toBe('remote');
  });

  it('toggles the quick checkboxes', async () => {
    const s = setup();
    const boxes = screen.getAllByRole('checkbox');
    for (const box of boxes) await s.user.click(box);
    expect(s.filters).toMatchObject({
      highMatchOnly: true, visaSponsorshipOnly: true, closingSoonOnly: true, verifiedOnly: true,
    });
  });

  it('shows the real match threshold', () => {
    setup();
    expect(screen.getByText('60%+ match with your profile')).toBeInTheDocument();
  });

  it('disables the match filter when there are no scores', async () => {
    const s = setup({ canMatch: false });
    const toggle = screen.getByLabelText('High profile match only');
    expect(toggle).toBeDisabled();
    expect(screen.getByText('Sign in as a student with a profile')).toBeInTheDocument();
    await s.user.click(toggle);
    expect(s.filters.highMatchOnly).toBe(false);
  });

  it('picks and clears an education level', async () => {
    const s = setup();
    await s.user.click(screen.getByRole('combobox', { name: 'Target Education Level' }));
    await s.user.click(await screen.findByRole('option', { name: "Postgraduate / Master's / PhD" }));
    expect(s.filters.educationLevel).toBe('Postgraduate');

    await s.user.click(screen.getByRole('button', { name: 'Clear education level' }));
    expect(s.filters.educationLevel).toBe('');
  });

  it('calls onReset', async () => {
    const s = setup();
    await s.user.click(screen.getByRole('button', { name: /reset/i }));
    expect(s.onReset).toHaveBeenCalledTimes(1);
  });
});
