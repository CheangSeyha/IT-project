import type { FilterState, LocationType, OpportunityCategory, SortOrder, WorkFormat } from '@/types';

export const CATEGORIES: OpportunityCategory[] = ['job', 'internship', 'scholarship', 'upskilling', 'school_work'];

export const SORT_ORDERS: SortOrder[] = ['newest', 'deadline', 'title_asc', 'title_desc'];

export const DEFAULT_FILTERS: FilterState = {
  sort: 'newest',
  searchQuery: '',
  category: 'all',
  locationType: 'all',
  provinceCity: '',
  country: '',
  fieldOfStudy: '',
  educationLevel: '',
  workFormat: 'all',
  visaSponsorshipOnly: false,
  closingSoonOnly: false,
  verifiedOnly: false,
  highMatchOnly: false,
};

const SCOPES: LocationType[] = ['local', 'international'];
const FORMATS: WorkFormat[] = ['on_site', 'remote', 'hybrid'];

/**
 * Catalogue filters <-> the /opportunities address bar, so a search can be shared, bookmarked
 * and kept by the back button. Only non-default values are written.
 */
export function filtersToParams(f: FilterState): URLSearchParams {
  const p = new URLSearchParams();
  if (f.searchQuery.trim()) p.set('q', f.searchQuery.trim());
  if (f.category !== 'all') p.set('category', f.category);
  if (f.locationType !== 'all') p.set('scope', f.locationType);
  if (f.provinceCity) p.set('province', f.provinceCity);
  if (f.country) p.set('country', f.country);
  if (f.fieldOfStudy) p.set('field', f.fieldOfStudy);
  if (f.educationLevel) p.set('education', f.educationLevel);
  if (f.workFormat !== 'all') p.set('format', f.workFormat);
  if (f.visaSponsorshipOnly) p.set('visa', '1');
  if (f.closingSoonOnly) p.set('closing', '1');
  if (f.verifiedOnly) p.set('verified', '1');
  if (f.highMatchOnly) p.set('match', 'high');
  if (f.sort && f.sort !== 'newest') p.set('sort', f.sort);
  return p;
}

export function paramsToFilters(p: URLSearchParams | { get(name: string): string | null }): FilterState {
  const category = p.get('category') as OpportunityCategory | null;
  const scope = p.get('scope') as LocationType | null;
  const format = p.get('format') as WorkFormat | null;
  const sort = p.get('sort') as SortOrder | null;
  return {
    ...DEFAULT_FILTERS,
    sort: sort && SORT_ORDERS.includes(sort) ? sort : 'newest',
    searchQuery: p.get('q') ?? '',
    category: category && CATEGORIES.includes(category) ? category : 'all',
    locationType: scope && SCOPES.includes(scope) ? scope : 'all',
    provinceCity: p.get('province') ?? '',
    country: p.get('country') ?? '',
    fieldOfStudy: p.get('field') ?? '',
    educationLevel: p.get('education') ?? '',
    workFormat: format && FORMATS.includes(format) ? format : 'all',
    visaSponsorshipOnly: p.get('visa') === '1',
    closingSoonOnly: p.get('closing') === '1',
    verifiedOnly: p.get('verified') === '1',
    highMatchOnly: p.get('match') === 'high',
  };
}

/** `/opportunities?…` for a partial set of filters (landing page search, category tiles). */
export function catalogueHref(partial: Partial<FilterState> = {}): string {
  const qs = filtersToParams({ ...DEFAULT_FILTERS, ...partial }).toString();
  return qs ? `/opportunities?${qs}` : '/opportunities';
}

/** How many filters (besides the search text and the sort order) are on: the badge on the filter button. */
export function activeFilterCount(f: FilterState): number {
  const p = filtersToParams({ ...f, searchQuery: '', sort: 'newest' });
  return Array.from(p.keys()).length;
}
