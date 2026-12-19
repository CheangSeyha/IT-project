'use client';

import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { ArrowUpDown, ChevronDown, Compass, Search, SlidersHorizontal, X } from 'lucide-react';
import type { FilterState, Opportunity, OpportunityCategory, SortOrder } from '@/types';
import { useLanguage, categoryLabel } from '@/lib/i18n';
import { CATEGORIES, DEFAULT_FILTERS, SORT_ORDERS, activeFilterCount, filtersToParams, paramsToFilters } from '@/lib/catalogue';
import { cn } from '@/lib/utils';
import {
  CATALOGUE_PAGE_SIZE,
  HIGH_MATCH_THRESHOLD,
  canGetMatchScores,
  fetchCategoryCounts,
  fetchOpportunities,
} from '@/services/api';
import { useOpportunityActions } from '@/hooks/useOpportunityActions';
import { useLoadOnScroll } from '@/hooks/useLoadOnScroll';
import { Navbar } from '@/components/Navbar';
import { Footer } from '@/components/Footer';
import { FilterSidebar } from '@/components/FilterSidebar';
import { OpportunityCard } from '@/components/OpportunityCard';
import { Button, CardSkeleton, EmptyState, Modal } from '@/components/ui';

const SEARCH_DEBOUNCE_MS = 400;

export default function OpportunitiesPage() {
  return (
    <Suspense fallback={null}>
      <Catalogue />
    </Suspense>
  );
}

function Catalogue() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { language, toggleLanguage, t } = useLanguage();

  const actions = useOpportunityActions();
  const canMatch = canGetMatchScores(actions.currentUser);

  // The address bar is the source of truth on first load; after that the filters write back to it.
  const [filters, setFilters] = useState<FilterState>(() => paramsToFilters(searchParams));
  const [searchText, setSearchText] = useState(filters.searchQuery);
  const [filtersOpen, setFiltersOpen] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      setFilters(prev => (prev.searchQuery === searchText ? prev : { ...prev, searchQuery: searchText }));
    }, SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [searchText]);

  useEffect(() => {
    const qs = filtersToParams(filters).toString();
    if (qs !== searchParams.toString()) router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    // searchParams is read only to avoid a needless replace; filters drive this effect.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filters, pathname, router]);

  // Back / forward: take the filters from the address the browser went to.
  useEffect(() => {
    const onPop = () => {
      const next = paramsToFilters(new URLSearchParams(window.location.search));
      setFilters(next);
      setSearchText(next.searchQuery);
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  // The match filter means nothing without a score (e.g. after signing out).
  useEffect(() => {
    if (actions.loaded && !canMatch) setFilters(prev => (prev.highMatchOnly ? { ...prev, highMatchOnly: false } : prev));
  }, [actions.loaded, canMatch]);

  const [opportunities, setOpportunities] = useState<Opportunity[]>([]);
  const [total, setTotal] = useState(0);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadMoreError, setLoadMoreError] = useState(false);
  const latestRequest = useRef(0);

  const load = useCallback(async () => {
    const request = ++latestRequest.current;
    setLoading(true);
    setLoadError(false);
    try {
      const [data, nextCounts] = await Promise.all([
        fetchOpportunities(filters, { page: 1, pageSize: CATALOGUE_PAGE_SIZE, logSearch: true }),
        fetchCategoryCounts(filters),
      ]);
      if (request !== latestRequest.current) return;
      setOpportunities(data.items);
      setTotal(data.total);
      setCounts(nextCounts);
      setPage(1);
      setLoadMoreError(false);
    } catch {
      if (request === latestRequest.current) setLoadError(true);
    } finally {
      if (request === latestRequest.current) setLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    load();
  }, [load]);

  const hasMore = opportunities.length < total;

  // UI-20: the next 10 load when the sentinel under the grid scrolls into view.
  const loadMore = useCallback(async () => {
    const request = latestRequest.current;
    setLoadingMore(true);
    setLoadMoreError(false);
    try {
      const next = await fetchOpportunities(filters, { page: page + 1, pageSize: CATALOGUE_PAGE_SIZE });
      if (request !== latestRequest.current) return;
      setOpportunities(prev => {
        const seen = new Set(prev.map(o => o.id));
        return [...prev, ...next.items.filter(o => !seen.has(o.id))];
      });
      setTotal(next.total);
      setPage(page + 1);
    } catch {
      // Stop auto-loading (no retry loop while offline); the "Try again" button takes over.
      if (request === latestRequest.current) setLoadMoreError(true);
    } finally {
      setLoadingMore(false);
    }
  }, [filters, page]);

  const sentinelRef = useLoadOnScroll<HTMLDivElement>(loadMore, hasMore && !loading && !loadingMore && !loadMoreError);

  // Clearing filters keeps the chosen order: sorting is not a filter.
  const resetFilters = () => {
    setSearchText('');
    setFilters(prev => ({ ...DEFAULT_FILTERS, sort: prev.sort }));
  };

  const sortLabels: Record<SortOrder, string> = {
    newest: t('Newest first', 'ថ្មីបំផុតមុន'),
    deadline: t('Deadline: soonest first', 'ថ្ងៃផុតកំណត់៖ ជិតបំផុតមុន'),
    title_asc: t('Title: A to Z', 'ចំណងជើង៖ A ដល់ Z'),
    title_desc: t('Title: Z to A', 'ចំណងជើង៖ Z ដល់ A'),
  };

  const setCategory = (category: OpportunityCategory | 'all') => setFilters(prev => ({ ...prev, category }));
  const filterCount = activeFilterCount({ ...filters, category: 'all' });
  const allCount = useMemo(() => CATEGORIES.reduce((sum, c) => sum + (counts[c] ?? 0), 0), [counts]);

  // Removable chips for what is switched on (besides the category row, which shows itself).
  const chips: { key: string; label: string; clear: () => void }[] = [];
  if (filters.searchQuery)
    chips.push({ key: 'q', label: `“${filters.searchQuery}”`, clear: () => { setSearchText(''); setFilters(p => ({ ...p, searchQuery: '' })); } });
  if (filters.locationType !== 'all')
    chips.push({
      key: 'scope',
      label: filters.locationType === 'local' ? t('Cambodia', 'កម្ពុជា') : t('Overseas', 'ក្រៅប្រទេស'),
      clear: () => setFilters(p => ({ ...p, locationType: 'all' })),
    });
  if (filters.highMatchOnly)
    chips.push({
      key: 'match',
      label: t(`${HIGH_MATCH_THRESHOLD}%+ match`, `ត្រូវគ្នា ${HIGH_MATCH_THRESHOLD}%+`),
      clear: () => setFilters(p => ({ ...p, highMatchOnly: false })),
    });

  const closeFilters = useCallback(() => setFiltersOpen(false), []);

  return (
    <div lang={language} className="min-h-screen flex flex-col bg-paper text-ink">
      <Navbar bookmarkCount={actions.savedCount} />

      <main className="flex-1">
        {/* Search header */}
        <section className="bg-surface border-b border-line">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 pb-5">
            <h1 className="text-2xl sm:text-3xl font-bold">{t('Explore opportunities', 'ស្វែងរកឱកាស')}</h1>
            <p className="text-muted mt-1">
              {t(
                'Jobs, internships, scholarships and courses in Cambodia and abroad.',
                'ការងារ កម្មសិក្សា អាហារូបករណ៍ និងវគ្គសិក្សា នៅកម្ពុជា និងបរទេស។'
              )}
            </p>

            <form
              role="search"
              onSubmit={e => {
                e.preventDefault();
                setFilters(prev => ({ ...prev, searchQuery: searchText }));
              }}
              className="mt-5 flex gap-2 max-w-2xl"
            >
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted" aria-hidden />
                <input
                  type="search"
                  value={searchText}
                  onChange={e => setSearchText(e.target.value)}
                  aria-label={t('Search opportunities', 'ស្វែងរកឱកាស')}
                  placeholder={t('Try “data analyst”, “Japan” or “Python”', 'សាកល្បង “អ្នកវិភាគទិន្នន័យ” “ជប៉ុន” ឬ “Python”')}
                  className="w-full h-11 pl-9 pr-9 rounded-lg border border-line bg-surface text-base placeholder:text-neutral-400 focus:outline-none focus:border-primary-600 focus:ring-2 focus:ring-primary-600/20"
                />
                {searchText && (
                  <button
                    type="button"
                    onClick={() => setSearchText('')}
                    aria-label={t('Clear search', 'លុបការស្វែងរក')}
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded-md text-muted hover:text-ink"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
              <Button type="submit" size="lg" className="h-11">
                {t('Search', 'ស្វែងរក')}
              </Button>
            </form>

            {/* Category filter chips */}
            <div role="group" aria-label={t('Category', 'ប្រភេទ')} className="mt-5 flex gap-2 overflow-x-auto pb-1 -mx-4 px-4 sm:mx-0 sm:px-0">
              {(['all', ...CATEGORIES] as const).map(cat => {
                const selected = filters.category === cat;
                const count = cat === 'all' ? allCount : counts[cat] ?? 0;
                return (
                  <button
                    key={cat}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => setCategory(cat)}
                    className={cn(
                      'h-9 px-3.5 rounded-full border text-sm font-medium whitespace-nowrap inline-flex items-center gap-2 transition-colors',
                      selected ? 'bg-ink text-white border-ink' : 'bg-surface border-line text-neutral-700 hover:border-neutral-400'
                    )}
                  >
                    {cat === 'all' ? t('All', 'ទាំងអស់') : categoryLabel(cat, language)}
                    <span className={cn('text-xs tabular-nums', selected ? 'text-white/70' : 'text-muted')}>{count}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        <div id="work-catalog" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 scroll-mt-16">
          <div className="space-y-4">
              {/* Result bar: filter button (opens the modal), result count and chips, then the sort menu */}
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setFiltersOpen(true)}
                  aria-haspopup="dialog"
                  aria-expanded={filtersOpen}
                  aria-label={
                    filterCount > 0
                      ? t(`Filters (${filterCount} on)`, `តម្រង (បើក ${filterCount})`)
                      : t('Filters', 'តម្រង')
                  }
                  title={t('Filters', 'តម្រង')}
                  className={cn(
                    'relative h-10 w-10 shrink-0 inline-flex items-center justify-center rounded-lg border transition-colors',
                    filterCount > 0
                      ? 'bg-primary-50 border-primary-600 text-primary-700'
                      : 'bg-surface border-line text-neutral-700 hover:border-neutral-400 hover:text-ink'
                  )}
                >
                  <SlidersHorizontal className="w-[18px] h-[18px]" aria-hidden />
                  {filterCount > 0 && (
                    <span
                      aria-hidden
                      className="absolute -top-1.5 -right-1.5 min-w-[1.25rem] h-5 px-1 rounded-full bg-primary-600 text-white text-[0.7rem] font-bold leading-5 text-center tabular-nums"
                    >
                      {filterCount}
                    </span>
                  )}
                </button>
                <p className="text-sm text-muted" aria-live="polite">
                  {loading ? (
                    t('Loading listings…', 'កំពុងផ្ទុកបញ្ជី…')
                  ) : (
                    <span>
                      {t('Showing', 'បង្ហាញ')} <strong className="text-ink font-semibold">{opportunities.length}</strong>{' '}
                      {hasMore && (
                        <>
                          {t('of', 'ក្នុងចំណោម')} <strong className="text-ink font-semibold">{total}</strong>{' '}
                        </>
                      )}
                      {t('listings', 'ឱកាស')}
                    </span>
                  )}
                </p>
                {chips.map(chip => (
                  <span key={chip.key} className="inline-flex items-center gap-1 h-7 pl-2.5 pr-1 rounded-full bg-neutral-100 text-sm text-ink">
                    {chip.label}
                    <button
                      type="button"
                      onClick={chip.clear}
                      className="p-0.5 rounded-full hover:bg-neutral-200"
                      aria-label={t(`Remove filter ${chip.label}`, `លុបតម្រង ${chip.label}`)}
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </span>
                ))}

                <label className="ml-auto relative inline-flex items-center">
                  <span className="sr-only">{t('Sort listings', 'តម្រៀបឱកាស')}</span>
                  <ArrowUpDown className="pointer-events-none absolute left-3 w-4 h-4 text-muted" aria-hidden />
                  <select
                    value={filters.sort ?? 'newest'}
                    onChange={e => setFilters(prev => ({ ...prev, sort: e.target.value as SortOrder }))}
                    className={cn(
                      'h-10 appearance-none rounded-lg border bg-surface pl-9 pr-9 text-sm font-medium text-ink cursor-pointer',
                      'focus:outline-none focus:border-primary-600 focus:ring-2 focus:ring-primary-600/20',
                      filters.sort && filters.sort !== 'newest' ? 'border-primary-600' : 'border-line hover:border-neutral-400'
                    )}
                  >
                    {SORT_ORDERS.map(order => (
                      <option key={order} value={order}>
                        {sortLabels[order]}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="pointer-events-none absolute right-3 w-4 h-4 text-muted" aria-hidden />
                </label>
              </div>

              {loading && opportunities.length === 0 ? (
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                  {Array.from({ length: 4 }, (_, i) => (
                    <CardSkeleton key={i} />
                  ))}
                </div>
              ) : loadError ? (
                <EmptyState
                  icon={Compass}
                  title={t("Couldn't load listings", 'មិនអាចផ្ទុកបញ្ជីបានទេ')}
                  description={t('Check your connection, then try again.', 'សូមពិនិត្យការតភ្ជាប់ រួចព្យាយាមម្តងទៀត។')}
                  action={<Button onClick={load}>{t('Try again', 'ព្យាយាមម្តងទៀត')}</Button>}
                />
              ) : opportunities.length === 0 ? (
                <EmptyState
                  icon={Compass}
                  title={t('No matching opportunities found', 'រកមិនឃើញឱកាសដែលត្រូវគ្នាទេ')}
                  description={t(
                    'Try fewer words, or clear some filters.',
                    'សាកល្បងពាក្យតិចជាងនេះ ឬលុបតម្រងខ្លះចេញ។'
                  )}
                  action={<Button onClick={resetFilters}>{t('Clear all filters', 'លុបតម្រងទាំងអស់')}</Button>}
                />
              ) : (
                <div className={cn('grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 transition-opacity', loading && 'opacity-60')}>
                  {opportunities.map(opp => (
                    <OpportunityCard
                      key={opp.id}
                      opportunity={actions.withBookmark(opp)}
                      onSelect={actions.openDetails}
                      onToggleBookmark={() => actions.toggleBookmark(opp)}
                      showStudentActions={actions.isApplicant}
                      language={language}
                    />
                  ))}
                </div>
              )}

              {hasMore && !loading && (
                <>
                  {loadingMore && (
                    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4" aria-hidden>
                      <CardSkeleton />
                      <CardSkeleton />
                      <CardSkeleton />
                    </div>
                  )}
                  {loadMoreError ? (
                    <div className="pt-2 flex flex-col items-center gap-2" role="alert">
                      <p className="text-sm text-muted">
                        {t("Couldn't load more listings. Check your connection.", 'មិនអាចផ្ទុកបញ្ជីបន្ថែមបានទេ។ សូមពិនិត្យការតភ្ជាប់។')}
                      </p>
                      <Button variant="secondary" onClick={loadMore}>
                        {t('Try again', 'ព្យាយាមម្តងទៀត')}
                      </Button>
                    </div>
                  ) : (
                    <div ref={sentinelRef} className="h-px" aria-hidden />
                  )}
                </>
              )}
          </div>
        </div>
      </main>

      <Modal
        open={filtersOpen}
        onClose={closeFilters}
        title={t('Filters', 'តម្រង')}
        description={t('Results update as you choose.', 'លទ្ធផលធ្វើបច្ចុប្បន្នភាពពេលអ្នកជ្រើសរើស។')}
        closeLabel={t('Close filters', 'បិទតម្រង')}
        footer={
          <div className="flex items-center justify-between gap-3">
            <Button variant="ghost" onClick={resetFilters} disabled={filterCount === 0 && !filters.searchQuery && filters.category === 'all'}>
              {t('Clear all', 'លុបទាំងអស់')}
            </Button>
            <Button onClick={closeFilters} className="min-w-[10rem]">
              {loading ? t('Loading…', 'កំពុងផ្ទុក…') : t(`Show ${total} listings`, `បង្ហាញ ${total} ឱកាស`)}
            </Button>
          </div>
        }
      >
        <FilterSidebar
          filters={filters}
          setFilters={setFilters}
          onReset={resetFilters}
          language={language}
          canMatch={canMatch}
          embedded
        />
      </Modal>

      {actions.modals}
      <Footer language={language} onLanguageToggle={toggleLanguage} />
    </div>
  );
}
