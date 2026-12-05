'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  BarChart3,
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

const CATEGORY_ROWS: { id: OpportunityCategory; label: string; km: string; bar: string }[] = [
  { id: 'job', label: 'Jobs', km: 'ការងារ', bar: 'bg-blue-600' },
  { id: 'internship', label: 'Internships', km: 'កម្មសិក្សា', bar: 'bg-purple-600' },
  { id: 'scholarship', label: 'Scholarships', km: 'អាហារូបករណ៍', bar: 'bg-amber-500' },
  { id: 'upskilling', label: 'Upskilling & Bootcamps', km: 'វគ្គបណ្តុះបណ្តាល', bar: 'bg-emerald-600' },
  { id: 'school_work', label: 'School Work & Research', km: 'កិច្ចការសាលា & ការស្រាវជ្រាវ', bar: 'bg-indigo-500' },
];

/** "+50%", "-20%", or "new" when there's nothing to compare with. */
export function ChangeBadge({ pct }: { pct: number | null }) {
  const { t } = useLanguage();
  if (pct === null) {
    return <span className="px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 font-bold text-[0.7rem]">{t('new', 'ថ្មី')}</span>;
  }
  const cls = pct > 0 ? 'bg-emerald-100 text-emerald-800' : pct < 0 ? 'bg-rose-100 text-rose-800' : 'bg-slate-100 text-slate-600';
  return <span className={`px-2 py-0.5 rounded-full font-bold text-[0.7rem] ${cls}`}>{pct > 0 ? `+${pct}` : pct}%</span>;
}

function Kpi({ label, value, icon, note }: { label: string; value: number; icon: React.ReactNode; note: React.ReactNode }) {
  return (
    <div className="bg-white p-5 rounded-2xl border border-gray-200/80 shadow-sm">
      <div className="flex items-center justify-between text-xs text-gray-500 font-medium">
        <span>{label}</span>
        {icon}
      </div>
      <span className="text-2xl font-black text-gray-900 mt-2 block">{value.toLocaleString()}</span>
      <span className="text-[0.75rem] text-gray-500 font-medium mt-1 flex items-center gap-1">{note}</span>
    </div>
  );
}

function Panel({ title, empty, children }: { title: string; empty?: string | false; children: React.ReactNode }) {
  return (
    <div className="bg-white p-5 rounded-2xl border border-gray-200/80 shadow-sm space-y-4">
      <h3 className="text-xs font-bold text-gray-900 uppercase tracking-wider">{title}</h3>
      {empty ? <p className="text-xs text-gray-400 py-6 text-center">{empty}</p> : children}
    </div>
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

  const topKeywords = data?.top_keywords || [];
  const oppViews = data?.opportunity_views ?? 0;
  const bookmarks = data?.student_bookmarks ?? 0;
  const appsStarted = data?.applications_started ?? 0;
  const verifiedPostings = data?.verified_postings ?? 0;
  const categoryDist = data?.category_distribution || {
    scholarship: 0,
    job: 0,
    internship: 0,
    upskilling: 0,
    school_work: 0,
  };

  if (loading) {
    return (
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-16 flex items-center justify-center">
        <div className="flex items-center space-x-3 text-slate-500 text-xs font-semibold">
          <div className="w-5 h-5 rounded-full border-2 border-blue-600 border-t-transparent animate-spin" />
          <span>{t('Loading engagement analytics...', 'កំពុងផ្ទុកទិន្នន័យវិភាគការចូលរួម...')}</span>
        </div>
      </div>
    );
  }

  if (failed || !data) {
    return (
      <div className="max-w-6xl mx-auto px-4 py-16 text-center space-y-3">
        <AlertTriangle className="w-6 h-6 text-amber-500 mx-auto" />
        <p className="text-sm font-bold text-slate-900">
          {t("Couldn't load analytics. Check your connection.", 'មិនអាចផ្ទុកការវិភាគបានទេ។ សូមពិនិត្យការតភ្ជាប់។')}
        </p>
        <button
          onClick={load}
          className="inline-flex items-center space-x-1.5 px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-800 text-xs font-bold"
        >
          <RotateCw className="w-3.5 h-3.5" />
          <span>{t('Try again', 'ព្យាយាមម្តងទៀត')}</span>
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      <div>
        <div className="flex items-center space-x-2">
          <BarChart3 className="w-5 h-5 text-blue-600" />
          <h2 className="text-xl font-extrabold text-gray-900">{t('Student Opportunity Engagement Analytics', 'ការវិភាគការចូលរួមរបស់សិស្សលើឱកាស')}</h2>
        </div>
        <p className="text-xs text-gray-500 mt-1">
          {t('Counted from real activity: listing views, catalogue searches, bookmarks and tracked applications.', 'រាប់ពីសកម្មភាពពិត៖ ការមើលឱកាស ការស្វែងរក ការរក្សាទុក និងពាក្យស្នើសុំដែលបានតាមដាន។')}
        </p>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
        <Kpi
          label={t('Views (7 days)', 'ការមើល (៧ ថ្ងៃ)')}
          value={data.views_last_7_days}
          icon={<Eye className="w-4 h-4 text-blue-600" />}
          note={<><ChangeBadge pct={data.views_change_pct} /> {t('vs previous 7 days', 'ធៀបនឹង ៧ ថ្ងៃមុន')}</>}
        />
        <Kpi
          label={t('All-time Views', 'ការមើលសរុប')}
          value={data.opportunity_views}
          icon={<TrendingUp className="w-4 h-4 text-blue-600" />}
          note={t('Listing opens', 'ចំនួនដងបើកមើល')}
        />
        <Kpi
          label={t('Signed-in Viewers', 'អ្នកមើលដែលបានចូលគណនី')}
          value={data.unique_viewers}
          icon={<Users className="w-4 h-4 text-indigo-600" />}
          note={t('Different people', 'មនុស្សផ្សេងៗគ្នា')}
        />
        <Kpi
          label={t('Searches (30 days)', 'ការស្វែងរក (៣០ ថ្ងៃ)')}
          value={data.searches_last_30_days}
          icon={<Search className="w-4 h-4 text-slate-600" />}
          note={t('In the catalogue', 'ក្នុងបញ្ជីឱកាស')}
        />
        <Kpi
          label={t('Bookmarks', 'ការរក្សាទុក')}
          value={data.student_bookmarks}
          icon={<Bookmark className="w-4 h-4 text-purple-600" />}
          note={t('Saved by students', 'រក្សាទុកដោយសិស្ស')}
        />
        <Kpi
          label={t('Applications Tracked', 'ពាក្យស្នើសុំដែលបានតាមដាន')}
          value={data.applications_started}
          icon={<ShieldCheck className="w-4 h-4 text-emerald-600" />}
          note={t(`${data.verified_postings} verified postings`, `ការបង្ហោះដែលបានផ្ទៀងផ្ទាត់ ${data.verified_postings}`)}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Panel title={t('Top Student Searches (30 days)', 'ការស្វែងរកកំពូលរបស់សិស្ស (៣០ ថ្ងៃ)')} empty={data.top_searches.length === 0 && t('No searches recorded yet.', 'មិនទាន់មានការស្វែងរកនៅឡើយទេ។')}>
          <ul className="space-y-2">
            {data.top_searches.map(item => (
              <li key={item.query} className="flex items-center justify-between p-3 rounded-xl bg-gray-50 text-xs">
                <div>
                  <span className="font-bold text-gray-800">&ldquo;{item.query}&rdquo;</span>
                  <span className="text-gray-400 block text-[0.75rem] mt-0.5">
                    {isKm ? `ស្វែងរក ${item.count} ដង` : `${item.count} ${item.count === 1 ? 'search' : 'searches'}`}
                    {item.previous_count > 0 &&
                      (isKm ? ` · ${item.previous_count} ដងក្នុងខែមុន` : ` · ${item.previous_count} the month before`)}
                  </span>
                </div>
                <ChangeBadge pct={item.change_pct} />
              </li>
            ))}
          </ul>
        </Panel>

        <Panel title={t('Most Viewed Listings (30 days)', 'ឱកាសដែលមានអ្នកមើលច្រើនបំផុត (៣០ ថ្ងៃ)')} empty={data.top_viewed.length === 0 && t('No listing views recorded yet.', 'មិនទាន់មានការមើលឱកាសនៅឡើយទេ។')}>
          <ul className="space-y-2">
            {data.top_viewed.map(item => (
              <li key={item.id} className="flex items-center justify-between gap-3 p-3 rounded-xl bg-gray-50 text-xs">
                <div className="min-w-0">
                  <Link href={`/opportunities/${item.id}`} className="font-bold text-gray-800 hover:text-blue-700 block truncate">
                    {item.title}
                  </Link>
                  <span className="text-gray-400 block text-[0.75rem] mt-0.5 truncate">{item.organization}</span>
                </div>
                <span className="shrink-0 font-bold text-gray-700">
                  {isKm ? `មើល ${item.views} ដង` : `${item.views} ${item.views === 1 ? 'view' : 'views'}`}
                </span>
              </li>
            ))}
          </ul>
        </Panel>

        <Panel title={t('Engagement by Category', 'ការចូលរួមតាមប្រភេទ')} empty={data.engagement_events === 0 && t('No views, bookmarks or applications yet.', 'មិនទាន់មានការមើល ការរក្សាទុក ឬពាក្យស្នើសុំនៅឡើយទេ។')}>
          <div className="space-y-3 text-xs">
            <div>
              <div className="flex justify-between font-semibold text-gray-700 mb-1">
                <span>International Scholarships</span>
                <span>{categoryDist.scholarship ?? 0}%</span>
              </div>
              <div className="w-full bg-gray-100 h-2.5 rounded-full overflow-hidden">
                <div className="bg-amber-500 h-full rounded-full" style={{ width: `${categoryDist.scholarship ?? 0}%` }}></div>
              </div>
            </div>

            <div>
              <div className="flex justify-between font-semibold text-gray-700 mb-1">
                <span>Local Software & Tech Jobs</span>
                <span>{categoryDist.job ?? 0}%</span>
              </div>
              <div className="w-full bg-gray-100 h-2.5 rounded-full overflow-hidden">
                <div className="bg-blue-600 h-full rounded-full" style={{ width: `${categoryDist.job ?? 0}%` }}></div>
              </div>
            </div>

            <div>
              <div className="flex justify-between font-semibold text-gray-700 mb-1">
                <span>Student Internships</span>
                <span>{categoryDist.internship ?? 0}%</span>
              </div>
              <div className="w-full bg-gray-100 h-2.5 rounded-full overflow-hidden">
                <div className="bg-purple-600 h-full rounded-full" style={{ width: `${categoryDist.internship ?? 0}%` }}></div>
              </div>
            </div>

            <div>
              <div className="flex justify-between font-semibold text-gray-700 mb-1">
                <span>Upskilling & Bootcamps</span>
                <span>{categoryDist.upskilling ?? 0}%</span>
              </div>
              <div className="w-full bg-gray-100 h-2.5 rounded-full overflow-hidden">
                <div className="bg-emerald-600 h-full rounded-full" style={{ width: `${categoryDist.upskilling ?? 0}%` }}></div>
              </div>
            </div>

            <div>
              <div className="flex justify-between font-semibold text-gray-700 mb-1">
                <span>School Work & Faculty Research</span>
                <span>{categoryDist.school_work ?? 0}%</span>
              </div>
              <div className="w-full bg-gray-100 h-2.5 rounded-full overflow-hidden">
                <div className="bg-indigo-600 h-full rounded-full" style={{ width: `${categoryDist.school_work ?? 0}%` }}></div>
              </div>
            </div>
          </div>
        </Panel>

        <div className="space-y-6">
          <Panel title={t('Skills Listings Ask For Most', 'ជំនាញដែលឱកាសទាមទារច្រើនបំផុត')} empty={data.top_listing_skills.length === 0 && t('No listings name skills yet.', 'មិនទាន់មានឱកាសណាបញ្ជាក់ជំនាញនៅឡើយទេ។')}>
            <ul className="flex flex-wrap gap-2">
              {data.top_listing_skills.map(item => (
                <li key={item.skill} className="px-3 py-1.5 rounded-xl bg-gray-50 border border-gray-100 text-xs">
                  <span className="font-bold text-gray-800">{item.skill}</span>
                  <span className="text-gray-400">
                    {' '}· {isKm ? `${item.listings} ឱកាស` : `${item.listings} ${item.listings === 1 ? 'listing' : 'listings'}`}
                  </span>
                </li>
              ))}
            </ul>
          </Panel>

          {data.searches_without_results.length > 0 && (
            <Panel title={t('Searches With No Results (30 days)', 'ការស្វែងរកដែលគ្មានលទ្ធផល (៣០ ថ្ងៃ)')}>
              <p className="text-[0.75rem] text-gray-500 -mt-2">
                {t(
                  "What students looked for but couldn't find: ideas for new postings.",
                  'អ្វីដែលសិស្សស្វែងរកតែរកមិនឃើញ៖ គំនិតសម្រាប់ការបង្ហោះថ្មី។'
                )}
              </p>
              <ul className="space-y-1.5">
                {data.searches_without_results.map(item => (
                  <li key={item.query} className="flex items-center justify-between text-xs">
                    <span className="flex items-center gap-1.5 font-semibold text-gray-700">
                      <SearchX className="w-3.5 h-3.5 text-rose-400" />
                      &ldquo;{item.query}&rdquo;
                    </span>
                    <span className="text-gray-400">{item.count}×</span>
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
