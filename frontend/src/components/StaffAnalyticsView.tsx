'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  Bookmark,
  Eye,
  RotateCw,
  Search,
  SearchX,
  ShieldCheck,
  TrendingUp,
  Users,
} from 'lucide-react';
import { OpportunityCategory, StaffAnalyticsData } from '@/types';
import { fetchStaffAnalytics } from '@/services/api';
import { useLanguage } from '@/lib/i18n';
import { Button, EmptyState } from '@/components/ui';

const CATEGORY_ROWS: { id: OpportunityCategory; label: string; km: string; bar: string }[] = [
  { id: 'job', label: 'Jobs', km: 'ការងារ', bar: 'bg-primary-600' },
  { id: 'internship', label: 'Internships', km: 'កម្មសិក្សា', bar: 'bg-staff-600' },
  { id: 'scholarship', label: 'Scholarships', km: 'អាហារូបករណ៍', bar: 'bg-accent-500' },
  { id: 'upskilling', label: 'Upskilling and bootcamps', km: 'វគ្គបណ្តុះបណ្តាល', bar: 'bg-teacher-600' },
  { id: 'school_work', label: 'School work and research', km: 'កិច្ចការសាលា & ការស្រាវជ្រាវ', bar: 'bg-success-600' },
];

/** "+50%", "-20%", or "new" when there's nothing to compare with. */
export function ChangeBadge({ pct }: { pct: number | null }) {
  const { t } = useLanguage();
  if (pct === null) {
    return <span className="px-2 py-0.5 rounded-md bg-primary-50 text-primary-700 font-medium text-xs">{t('new', 'ថ្មី')}</span>;
  }
  const cls = pct > 0 ? 'bg-success-50 text-success-700' : pct < 0 ? 'bg-danger-50 text-danger-700' : 'bg-neutral-100 text-neutral-700';
  return <span className={`px-1.5 py-0.5 rounded-md font-medium text-xs ${cls}`}>{pct > 0 ? `+${pct}` : pct}%</span>;
}

function Kpi({ label, value, icon, note }: { label: string; value: number; icon: React.ReactNode; note: React.ReactNode }) {
  return (
    <div className="bg-surface p-4 rounded-2xl border border-line">
      <div className="flex items-center justify-between gap-2 text-sm text-muted">
        <span>{label}</span>
        <span aria-hidden className="text-neutral-400">{icon}</span>
      </div>
      <span className="font-display text-2xl font-bold text-ink tabular-nums mt-1 block">{value.toLocaleString()}</span>
      <span className="text-xs text-muted mt-1 flex flex-wrap items-center gap-1">{note}</span>
    </div>
  );
}

function Panel({ title, empty, children }: { title: string; empty?: string | false; children: React.ReactNode }) {
  return (
    <section className="bg-surface p-5 rounded-2xl border border-line space-y-4">
      <h3 className="text-base font-semibold text-ink">{title}</h3>
      {empty ? <p className="text-sm text-muted py-4">{empty}</p> : children}
    </section>
  );
}

export const StaffAnalyticsView: React.FC = () => {
  const [data, setData] = useState<StaffAnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const { t, isKm } = useLanguage();

  const load = useCallback(() => {
    setLoading(true);
    setFailed(false);
    fetchStaffAnalytics()
      .then(setData)
      .catch(() => setFailed(true))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (loading) {
    return (
      <div className="grid grid-cols-2 lg:grid-cols-3 gap-3" aria-busy="true" aria-label={t('Loading analytics', 'កំពុងផ្ទុកការវិភាគ')}>
        {[0, 1, 2, 3, 4, 5].map(i => (
          <div key={i} className="h-24 rounded-2xl border border-line bg-surface animate-pulse" />
        ))}
      </div>
    );
  }

  if (failed || !data) {
    return (
      <EmptyState
        icon={AlertTriangle}
        title={t("Couldn't load analytics. Check your connection.", 'មិនអាចផ្ទុកការវិភាគបានទេ។ សូមពិនិត្យការតភ្ជាប់។')}
        action={
          <Button variant="secondary" onClick={load}>
            <RotateCw className="w-4 h-4" />
            {t('Try again', 'ព្យាយាមម្តងទៀត')}
          </Button>
        }
      />
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="sr-only">{t('Student engagement', 'ការចូលរួមរបស់សិស្ស')}</h2>
        <p className="text-sm text-muted">
          {t('Counted from real activity: listing views, catalogue searches, bookmarks and tracked applications.', 'រាប់ពីសកម្មភាពពិត៖ ការមើលឱកាស ការស្វែងរក ការរក្សាទុក និងពាក្យស្នើសុំដែលបានតាមដាន។')}
        </p>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
        <Kpi
          label={t('Views (7 days)', 'ការមើល (៧ ថ្ងៃ)')}
          value={data.views_last_7_days}
          icon={<Eye className="w-4 h-4" />}
          note={<><ChangeBadge pct={data.views_change_pct} /> {t('vs previous 7 days', 'ធៀបនឹង ៧ ថ្ងៃមុន')}</>}
        />
        <Kpi
          label={t('All-time views', 'ការមើលសរុប')}
          value={data.opportunity_views}
          icon={<TrendingUp className="w-4 h-4" />}
          note={t('Listing opens', 'ចំនួនដងបើកមើល')}
        />
        <Kpi
          label={t('Signed-in viewers', 'អ្នកមើលដែលបានចូលគណនី')}
          value={data.unique_viewers}
          icon={<Users className="w-4 h-4" />}
          note={t('Different people', 'មនុស្សផ្សេងៗគ្នា')}
        />
        <Kpi
          label={t('Searches (30 days)', 'ការស្វែងរក (៣០ ថ្ងៃ)')}
          value={data.searches_last_30_days}
          icon={<Search className="w-4 h-4" />}
          note={t('In the catalogue', 'ក្នុងបញ្ជីឱកាស')}
        />
        <Kpi
          label={t('Bookmarks', 'ការរក្សាទុក')}
          value={data.student_bookmarks}
          icon={<Bookmark className="w-4 h-4" />}
          note={t('Saved by students', 'រក្សាទុកដោយសិស្ស')}
        />
        <Kpi
          label={t('Applications tracked', 'ពាក្យស្នើសុំដែលបានតាមដាន')}
          value={data.applications_started}
          icon={<ShieldCheck className="w-4 h-4" />}
          note={t(`${data.verified_postings} verified postings`, `ការបង្ហោះដែលបានផ្ទៀងផ្ទាត់ ${data.verified_postings}`)}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Panel title={t('Top student searches (30 days)', 'ការស្វែងរកកំពូលរបស់សិស្ស (៣០ ថ្ងៃ)')} empty={data.top_searches.length === 0 && t('No searches recorded yet.', 'មិនទាន់មានការស្វែងរកនៅឡើយទេ។')}>
          <ul className="space-y-2">
            {data.top_searches.map(item => (
              <li key={item.query} className="flex items-center justify-between gap-2 p-3 rounded-xl bg-neutral-50 text-sm">
                <div className="min-w-0">
                  <span className="font-semibold text-ink block truncate">&ldquo;{item.query}&rdquo;</span>
                  <span className="text-muted block text-xs mt-0.5">
                    {isKm ? `ស្វែងរក ${item.count} ដង` : `${item.count} ${item.count === 1 ? 'search' : 'searches'}`}
                    {item.previous_count > 0 &&
                      (isKm ? ` · ${item.previous_count} ដងក្នុងខែមុន` : ` · ${item.previous_count} the month before`)}
                  </span>
                </div>
                <span className="shrink-0">
                  <ChangeBadge pct={item.change_pct} />
                </span>
              </li>
            ))}
          </ul>
        </Panel>

        <Panel title={t('Most viewed listings (30 days)', 'ឱកាសដែលមានអ្នកមើលច្រើនបំផុត (៣០ ថ្ងៃ)')} empty={data.top_viewed.length === 0 && t('No listing views recorded yet.', 'មិនទាន់មានការមើលឱកាសនៅឡើយទេ។')}>
          <ul className="space-y-2">
            {data.top_viewed.map(item => (
              <li key={item.id} className="flex items-center justify-between gap-3 p-3 rounded-xl bg-neutral-50 text-sm">
                <div className="min-w-0">
                  <Link href={`/opportunities/${item.id}`} className="font-semibold text-ink hover:text-primary-700 block truncate">
                    {item.title}
                  </Link>
                  <span className="text-muted block text-xs mt-0.5 truncate">{item.organization}</span>
                </div>
                <span className="shrink-0 font-semibold text-ink">
                  {isKm ? `មើល ${item.views} ដង` : `${item.views} ${item.views === 1 ? 'view' : 'views'}`}
                </span>
              </li>
            ))}
          </ul>
        </Panel>

        <Panel title={t('Engagement by category', 'ការចូលរួមតាមប្រភេទ')} empty={data.engagement_events === 0 && t('No views, bookmarks or applications yet.', 'មិនទាន់មានការមើល ការរក្សាទុក ឬពាក្យស្នើសុំនៅឡើយទេ។')}>
          <div className="space-y-3 text-sm">
            {CATEGORY_ROWS.map(row => {
              const pct = data.category_engagement[row.id] ?? 0;
              return (
                <div key={row.id}>
                  <div className="flex justify-between font-medium text-ink mb-1">
                    <span>{isKm ? row.km : row.label}</span>
                    <span>{pct}%</span>
                  </div>
                  <div
                    className="w-full bg-neutral-100 h-2.5 rounded-full overflow-hidden"
                    role="progressbar"
                    aria-label={isKm ? `ការចូលរួម ${row.km}` : `${row.label} engagement`}
                    aria-valuenow={pct}
                    aria-valuemin={0}
                    aria-valuemax={100}
                  >
                    <div className={`${row.bar} h-full rounded-full`} style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
            <p className="text-xs text-muted pt-1">
              {isKm
                ? `ផ្អែកលើសកម្មភាព ${data.engagement_events.toLocaleString()}៖ ការមើល ការរក្សាទុក និងពាក្យស្នើសុំដែលបានតាមដាន។`
                : `Based on ${data.engagement_events.toLocaleString()} ${data.engagement_events === 1 ? 'action' : 'actions'}: views, bookmarks and tracked applications.`}
            </p>
          </div>
        </Panel>

        <div className="space-y-6">
          <Panel title={t('Skills listings ask for most', 'ជំនាញដែលឱកាសទាមទារច្រើនបំផុត')} empty={data.top_listing_skills.length === 0 && t('No listings name skills yet.', 'មិនទាន់មានឱកាសណាបញ្ជាក់ជំនាញនៅឡើយទេ។')}>
            <ul className="flex flex-wrap gap-2">
              {data.top_listing_skills.map(item => (
                <li key={item.skill} className="px-3 py-1.5 rounded-xl bg-neutral-50 border border-line text-sm">
                  <span className="font-semibold text-ink">{item.skill}</span>
                  <span className="text-muted">
                    {' '}· {isKm ? `${item.listings} ឱកាស` : `${item.listings} ${item.listings === 1 ? 'listing' : 'listings'}`}
                  </span>
                </li>
              ))}
            </ul>
          </Panel>

          {data.searches_without_results.length > 0 && (
            <Panel title={t('Searches with no results (30 days)', 'ការស្វែងរកដែលគ្មានលទ្ធផល (៣០ ថ្ងៃ)')}>
              <p className="text-sm text-muted -mt-2">
                {t(
                  "What students looked for but couldn't find: ideas for new postings.",
                  'អ្វីដែលសិស្សស្វែងរកតែរកមិនឃើញ៖ គំនិតសម្រាប់ការបង្ហោះថ្មី។'
                )}
              </p>
              <ul className="space-y-1.5">
                {data.searches_without_results.map(item => (
                  <li key={item.query} className="flex items-center justify-between text-sm">
                    <span className="flex items-center gap-1.5 font-medium text-ink">
                      <SearchX className="w-3.5 h-3.5 text-danger-600" />
                      &ldquo;{item.query}&rdquo;
                    </span>
                    <span className="text-muted">{item.count}×</span>
                  </li>
                ))}
              </ul>
            </Panel>
          )}
        </div>
      </div>
    </div>
  );
};
