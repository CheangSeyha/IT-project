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

const CATEGORY_ROWS: { id: OpportunityCategory; label: string; bar: string }[] = [
  { id: 'job', label: 'Jobs', bar: 'bg-blue-600' },
  { id: 'internship', label: 'Internships', bar: 'bg-purple-600' },
  { id: 'scholarship', label: 'Scholarships', bar: 'bg-amber-500' },
  { id: 'upskilling', label: 'Upskilling & Bootcamps', bar: 'bg-emerald-600' },
  { id: 'school_work', label: 'School Work & Research', bar: 'bg-indigo-500' },
];

/** "+50%", "-20%", or "new" when there's nothing to compare with. */
export function ChangeBadge({ pct }: { pct: number | null }) {
  if (pct === null) {
    return <span className="px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 font-bold text-[10px]">new</span>;
  }
  const cls = pct > 0 ? 'bg-emerald-100 text-emerald-800' : pct < 0 ? 'bg-rose-100 text-rose-800' : 'bg-slate-100 text-slate-600';
  return <span className={`px-2 py-0.5 rounded-full font-bold text-[10px] ${cls}`}>{pct > 0 ? `+${pct}` : pct}%</span>;
}

function Kpi({ label, value, icon, note }: { label: string; value: number; icon: React.ReactNode; note: React.ReactNode }) {
  return (
    <div className="bg-white p-5 rounded-2xl border border-gray-200/80 shadow-sm">
      <div className="flex items-center justify-between text-xs text-gray-500 font-medium">
        <span>{label}</span>
        {icon}
      </div>
      <span className="text-2xl font-black text-gray-900 mt-2 block">{value.toLocaleString()}</span>
      <span className="text-[11px] text-gray-500 font-medium mt-1 flex items-center gap-1">{note}</span>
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
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-16 flex items-center justify-center">
        <div className="flex items-center space-x-3 text-slate-500 text-xs font-semibold">
          <div className="w-5 h-5 rounded-full border-2 border-blue-600 border-t-transparent animate-spin" />
          <span>Loading engagement analytics...</span>
        </div>
      </div>
    );
  }

  if (failed || !data) {
    return (
      <div className="max-w-6xl mx-auto px-4 py-16 text-center space-y-3">
        <AlertTriangle className="w-6 h-6 text-amber-500 mx-auto" />
        <p className="text-sm font-bold text-slate-900">Couldn&apos;t load analytics. Check your connection.</p>
        <button
          onClick={load}
          className="inline-flex items-center space-x-1.5 px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-800 text-xs font-bold"
        >
          <RotateCw className="w-3.5 h-3.5" />
          <span>Try again</span>
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      <div>
        <div className="flex items-center space-x-2">
          <BarChart3 className="w-5 h-5 text-blue-600" />
          <h2 className="text-xl font-extrabold text-gray-900">Student Opportunity Engagement Analytics</h2>
        </div>
        <p className="text-xs text-gray-500 mt-1">
          Counted from real activity: listing views, catalogue searches, bookmarks and tracked applications.
        </p>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
        <Kpi
          label="Views (7 days)"
          value={data.views_last_7_days}
          icon={<Eye className="w-4 h-4 text-blue-600" />}
          note={<><ChangeBadge pct={data.views_change_pct} /> vs previous 7 days</>}
        />
        <Kpi
          label="All-time Views"
          value={data.opportunity_views}
          icon={<TrendingUp className="w-4 h-4 text-blue-600" />}
          note="Listing opens"
        />
        <Kpi
          label="Signed-in Viewers"
          value={data.unique_viewers}
          icon={<Users className="w-4 h-4 text-indigo-600" />}
          note="Different people"
        />
        <Kpi
          label="Searches (30 days)"
          value={data.searches_last_30_days}
          icon={<Search className="w-4 h-4 text-slate-600" />}
          note="In the catalogue"
        />
        <Kpi
          label="Bookmarks"
          value={data.student_bookmarks}
          icon={<Bookmark className="w-4 h-4 text-purple-600" />}
          note="Saved by students"
        />
        <Kpi
          label="Applications Tracked"
          value={data.applications_started}
          icon={<ShieldCheck className="w-4 h-4 text-emerald-600" />}
          note={`${data.verified_postings} verified postings`}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Panel title="Top Student Searches (30 days)" empty={data.top_searches.length === 0 && 'No searches recorded yet.'}>
          <ul className="space-y-2">
            {data.top_searches.map(item => (
              <li key={item.query} className="flex items-center justify-between p-3 rounded-xl bg-gray-50 text-xs">
                <div>
                  <span className="font-bold text-gray-800">&ldquo;{item.query}&rdquo;</span>
                  <span className="text-gray-400 block text-[11px] mt-0.5">
                    {item.count} {item.count === 1 ? 'search' : 'searches'}
                    {item.previous_count > 0 && ` · ${item.previous_count} the month before`}
                  </span>
                </div>
                <ChangeBadge pct={item.change_pct} />
              </li>
            ))}
          </ul>
        </Panel>

        <Panel title="Most Viewed Listings (30 days)" empty={data.top_viewed.length === 0 && 'No listing views recorded yet.'}>
          <ul className="space-y-2">
            {data.top_viewed.map(item => (
              <li key={item.id} className="flex items-center justify-between gap-3 p-3 rounded-xl bg-gray-50 text-xs">
                <div className="min-w-0">
                  <Link href={`/opportunities/${item.id}`} className="font-bold text-gray-800 hover:text-blue-700 block truncate">
                    {item.title}
                  </Link>
                  <span className="text-gray-400 block text-[11px] mt-0.5 truncate">{item.organization}</span>
                </div>
                <span className="shrink-0 font-bold text-gray-700">
                  {item.views} {item.views === 1 ? 'view' : 'views'}
                </span>
              </li>
            ))}
          </ul>
        </Panel>

        <Panel title="Engagement by Category" empty={data.engagement_events === 0 && 'No views, bookmarks or applications yet.'}>
          <div className="space-y-3 text-xs">
            {CATEGORY_ROWS.map(row => {
              const pct = data.category_engagement[row.id] ?? 0;
              return (
                <div key={row.id}>
                  <div className="flex justify-between font-semibold text-gray-700 mb-1">
                    <span>{row.label}</span>
                    <span>{pct}%</span>
                  </div>
                  <div
                    className="w-full bg-gray-100 h-2.5 rounded-full overflow-hidden"
                    role="progressbar"
                    aria-label={`${row.label} engagement`}
                    aria-valuenow={pct}
                    aria-valuemin={0}
                    aria-valuemax={100}
                  >
                    <div className={`${row.bar} h-full rounded-full`} style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
            <p className="text-[11px] text-gray-400 pt-1">
              Based on {data.engagement_events.toLocaleString()} {data.engagement_events === 1 ? 'action' : 'actions'}:
              views, bookmarks and tracked applications.
            </p>
          </div>
        </Panel>

        <div className="space-y-6">
          <Panel title="Skills Listings Ask For Most" empty={data.top_listing_skills.length === 0 && 'No listings name skills yet.'}>
            <ul className="flex flex-wrap gap-2">
              {data.top_listing_skills.map(item => (
                <li key={item.skill} className="px-3 py-1.5 rounded-xl bg-gray-50 border border-gray-100 text-xs">
                  <span className="font-bold text-gray-800">{item.skill}</span>
                  <span className="text-gray-400"> · {item.listings} {item.listings === 1 ? 'listing' : 'listings'}</span>
                </li>
              ))}
            </ul>
          </Panel>

          {data.searches_without_results.length > 0 && (
            <Panel title="Searches With No Results (30 days)">
              <p className="text-[11px] text-gray-500 -mt-2">What students looked for but couldn&apos;t find: ideas for new postings.</p>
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
