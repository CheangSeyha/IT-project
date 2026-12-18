import { describe, it, expect } from 'vitest';
import { DEFAULT_FILTERS, filtersToParams, paramsToFilters, catalogueHref, activeFilterCount } from '@/lib/catalogue';

describe('catalogue URL filters (UI-01)', () => {
  it('writes nothing for the default filters', () => {
    expect(filtersToParams(DEFAULT_FILTERS).toString()).toBe('');
    expect(catalogueHref()).toBe('/opportunities');
  });

  it('round-trips every filter', () => {
    const f = {
      ...DEFAULT_FILTERS,
      searchQuery: 'python',
      category: 'scholarship' as const,
      locationType: 'international' as const,
      country: 'Japan',
      fieldOfStudy: 'Computer Science',
      educationLevel: "Bachelor's",
      workFormat: 'remote' as const,
      visaSponsorshipOnly: true,
      closingSoonOnly: true,
      verifiedOnly: true,
      highMatchOnly: true,
    };
    expect(paramsToFilters(filtersToParams(f))).toEqual(f);
  });

  it('ignores unknown values', () => {
    const f = paramsToFilters(new URLSearchParams('category=spaceship&scope=moon&format=teleport'));
    expect(f.category).toBe('all');
    expect(f.locationType).toBe('all');
    expect(f.workFormat).toBe('all');
  });

  it('builds a catalogue link and counts active filters', () => {
    expect(catalogueHref({ searchQuery: 'data', category: 'job' })).toBe('/opportunities?q=data&category=job');
    expect(activeFilterCount({ ...DEFAULT_FILTERS, searchQuery: 'x', category: 'job', verifiedOnly: true })).toBe(2);
  });

  // UI-19: the sort menu is shared in the link, but it is not a filter.
  it('keeps the sort in the URL without counting it as a filter', () => {
    const f = { ...DEFAULT_FILTERS, sort: 'deadline' as const };
    expect(filtersToParams(f).toString()).toBe('sort=deadline');
    expect(paramsToFilters(filtersToParams(f))).toEqual(f);
    expect(activeFilterCount(f)).toBe(0);
    expect(paramsToFilters(new URLSearchParams('sort=price')).sort).toBe('newest');
    expect(filtersToParams({ ...DEFAULT_FILTERS, sort: 'newest' }).toString()).toBe('');
  });
});
