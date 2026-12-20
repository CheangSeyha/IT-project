'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { toast } from 'sonner';
import {
  ArrowLeft,
  LayoutDashboard,
  Building,
  MapPin,
  Briefcase,
  ExternalLink,
  ShieldCheck,
  Bookmark,
  Share2,
  Check,
} from 'lucide-react';
import { Opportunity, UserRole } from '@/types';
import { fetchOpportunityById, getStoredUser, toggleBookmarkApi, recordOpportunityView } from '@/services/api';
import { Navbar } from '@/components/Navbar';
import { useLanguage, categoryLabel, workFormatLabel, dateLocale } from '@/lib/i18n';
import { safeExternalUrl } from '@/lib/utils';

// Roles that have their own dashboard page.
const DASHBOARD_PATH: Partial<Record<UserRole, string>> = {
  teacher: '/teacher',
  staff: '/staff',
  admin: '/admin',
};

export default function OpportunityDetailPage() {
  const params = useParams();
  const router = useRouter();
  const id = Number(params?.id);
  const [opp, setOpp] = useState<Opportunity | null>(null);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);
  const [bookmarked, setBookmarked] = useState(false);
  const [dashboardPath, setDashboardPath] = useState<string | null>(null);
  const { t, language } = useLanguage();

  useEffect(() => {
    const role = getStoredUser()?.role;
    setDashboardPath((role && DASHBOARD_PATH[role]) || null);
  }, []);

  const dashboardLink = dashboardPath && (
    <Link
      href={dashboardPath}
      className="inline-flex items-center space-x-1.5 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 px-3 py-1.5 rounded-xl shadow-2xs transition-colors"
    >
      <LayoutDashboard className="w-3.5 h-3.5" />
      <span>{t('Back to Dashboard', 'ត្រឡប់ទៅផ្ទាំងគ្រប់គ្រង')}</span>
    </Link>
  );

  useEffect(() => {
    async function load() {
      if (id) {
        const item = await fetchOpportunityById(id);
        setOpp(item);
        if (item) {
          setBookmarked(!!item.is_bookmarked);
          recordOpportunityView(item.id);
        }
      }
      setLoading(false);
    }
    load();
  }, [id]);

  const handleShare = () => {
    if (typeof window !== 'undefined') {
      navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      toast.success(t('Opportunity share link copied to clipboard!', 'បានចម្លងតំណចែករំលែកឱកាស!'));
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleToggleBookmark = async () => {
    const user = getStoredUser();
    if (!user) {
      toast.info(t('Sign in to save opportunities', 'ចូលគណនីដើម្បីរក្សាទុកឱកាស'), {
        action: {
          label: t('Sign In', 'ចូលគណនី'),
          onClick: () => router.push('/login'),
        },
      });
      return;
    }
    const newStatus = !bookmarked;
    setBookmarked(newStatus);
    try {
      await toggleBookmarkApi(id);
      toast.success(newStatus ? t('Saved to My Bookmarks', 'បានរក្សាទុកក្នុងចំណាំរបស់ខ្ញុំ') : t('Removed from Bookmarks', 'បានដកចេញពីចំណាំ'));
    } catch {
      toast.error(t('Failed to update bookmark', 'មិនអាចធ្វើបច្ចុប្បន្នភាពចំណាំបានទេ'));
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col font-sans">
        <Navbar />
        <div className="flex-1 flex items-center justify-center p-8">
          <div className="w-8 h-8 rounded-full border-2 border-blue-600 border-t-transparent animate-spin" />
        </div>
      </div>
    );
  }

  if (!opp) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col font-sans">
        <Navbar />
        <div className="flex-1 flex flex-col items-center justify-center p-8 space-y-4">
          <h2 className="text-xl font-bold text-slate-800">{t('Opportunity Listing Not Found', 'រកមិនឃើញឱកាសនេះទេ')}</h2>
          <p className="text-xs text-slate-500">{t('The listing may have expired or been removed.', 'ឱកាសនេះប្រហែលជាផុតកំណត់ ឬត្រូវបានលុបចេញ។')}</p>
          {dashboardLink}
          <Link
            href="/"
            className="px-4 py-2 bg-blue-600 text-white rounded-xl text-xs font-bold shadow-xs hover:bg-blue-700 transition-colors"
          >
            {t('← Back to Explore Catalog', '← ត្រឡប់ទៅបញ្ជីឱកាស')}
          </Link>
        </div>
      </div>
    );
  }

  const skillsList = opp.skills ? opp.skills.split(',').map(s => s.trim()).filter(Boolean) : [];

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col font-sans text-slate-900">
      <Navbar />

      <main className="max-w-4xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-8 space-y-6 flex-1">
        {/* Navigation & Actions */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            {dashboardLink}
            <Link
              href="/"
              className="inline-flex items-center space-x-1.5 text-xs font-bold text-slate-600 hover:text-slate-900 bg-white px-3 py-1.5 rounded-xl border border-slate-200/80 shadow-2xs transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>{t('Back to Opportunities', 'ត្រឡប់ទៅបញ្ជីឱកាស')}</span>
            </Link>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={handleShare}
              className="px-3 py-1.5 bg-white hover:bg-slate-50 border border-slate-200/80 rounded-xl text-xs font-bold text-slate-700 flex items-center space-x-1.5 shadow-2xs transition-colors"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Share2 className="w-3.5 h-3.5 text-slate-500" />}
              <span>{copied ? t('Copied', 'បានចម្លង') : t('Share', 'ចែករំលែក')}</span>
            </button>

            <button
              onClick={handleToggleBookmark}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center space-x-1.5 shadow-2xs transition-colors ${
                bookmarked
                  ? 'bg-purple-600 text-white'
                  : 'bg-white hover:bg-slate-50 border border-slate-200/80 text-slate-700'
              }`}
            >
              <Bookmark className={`w-3.5 h-3.5 ${bookmarked ? 'fill-white' : 'text-slate-500'}`} />
              <span>{bookmarked ? t('Saved', 'បានរក្សាទុក') : t('Bookmark', 'រក្សាទុក')}</span>
            </button>
          </div>
        </div>

        {/* Only the poster and admins can open a post that is not live yet. */}
        {opp.review_status && opp.review_status !== 'approved' && (
          <div
            role="status"
            className={`rounded-2xl border px-4 py-3 text-sm ${
              opp.review_status === 'rejected'
                ? 'bg-rose-50 border-rose-200 text-rose-800'
                : 'bg-amber-50 border-amber-200 text-amber-900'
            }`}
          >
            {opp.review_status === 'pending'
              ? t(
                  'Preview: this post is waiting for admin review. Students and the public can’t see it yet.',
                  'មើលជាមុន៖ ការបង្ហោះនេះកំពុងរង់ចាំអ្នកគ្រប់គ្រងពិនិត្យ។ សិស្ស និងសាធារណជនមិនទាន់អាចមើលឃើញទេ។'
                )
              : `${t('Not approved: ', 'មិនត្រូវបានអនុម័ត៖ ')}${opp.review_note ?? ''} ${t(
                  'Students can’t see it. Edit it in My postings to send it again.',
                  'សិស្សមិនអាចមើលឃើញទេ។ កែសម្រួលនៅក្នុងការបង្ហោះរបស់ខ្ញុំ ដើម្បីផ្ញើម្តងទៀត។'
                )}`}
          </div>
        )}

        {/* Opportunity Card Container */}
        <div className="bg-white rounded-3xl border border-slate-200/90 shadow-xs overflow-hidden">
          {/* Header Banner */}
          <div className="p-5 sm:p-8 bg-slate-900 text-white relative space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-full bg-blue-500/20 text-blue-200 border border-blue-400/30 text-[0.7rem] font-extrabold uppercase tracking-wider">
                {categoryLabel(opp.category, language)}
              </span>
              <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-200 border border-emerald-400/30 text-[0.7rem] font-extrabold flex items-center space-x-1">
                <ShieldCheck className="w-3 h-3" />
                <span>{opp.is_verified ? t('Verified Institutional Post', 'ការបង្ហោះដែលបានផ្ទៀងផ្ទាត់ដោយស្ថាប័ន') : t('Direct Crawl', 'ប្រមូលដោយផ្ទាល់')}</span>
              </span>
              <span className="px-2.5 py-0.5 rounded-full bg-white/10 text-slate-200 text-[0.7rem] font-bold">
                {opp.location_type === 'local' ? t('Cambodia Domestic', 'ក្នុងប្រទេសកម្ពុជា') : t('International Opportunity', 'ឱកាសអន្តរជាតិ')}
              </span>
            </div>

            <h1 className="text-xl sm:text-2xl font-black tracking-tight text-white break-words">{opp.title}</h1>

            <div className="flex flex-wrap items-center gap-4 text-xs text-slate-300 font-medium pt-1">
              <span className="flex items-center space-x-1 min-w-0">
                <Building className="w-4 h-4 text-blue-400 shrink-0" />
                <span className="text-white font-bold break-words">{opp.organization}</span>
              </span>
              <span className="flex items-center space-x-1">
                <MapPin className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>{opp.province_city || opp.country}</span>
              </span>
              <span className="flex items-center space-x-1">
                <Briefcase className="w-4 h-4 text-purple-400 shrink-0" />
                <span className="capitalize">{workFormatLabel(opp.work_format, language)}</span>
              </span>
            </div>
          </div>

          {/* Body Content */}
          <div className="p-5 sm:p-8 space-y-6 text-xs text-slate-700 leading-relaxed">
            {/* Quick Metrics */}
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3 p-4 rounded-2xl bg-slate-50 border border-slate-100">
              <div>
                <span className="text-slate-400 block font-medium">{t('Salary / Funding', 'ប្រាក់បៀវត្ស / មូលនិធិ')}</span>
                <span className="font-bold text-slate-900 mt-0.5 block">{opp.salary_or_funding || t('Standard / Unspecified', 'ស្តង់ដារ / មិនបានបញ្ជាក់')}</span>
              </div>
              <div>
                <span className="text-slate-400 block font-medium">{t('Application Deadline', 'ថ្ងៃផុតកំណត់ដាក់ពាក្យ')}</span>
                <span className="font-bold text-amber-700 mt-0.5 block">
                  {opp.deadline ? new Date(opp.deadline).toLocaleDateString(dateLocale(language)) : t('Rolling Admission', 'ទទួលពាក្យជាបន្តបន្ទាប់')}
                </span>
              </div>
              <div>
                <span className="text-slate-400 block font-medium">{t('Visa Sponsorship', 'ការធានាទិដ្ឋាការ')}</span>
                <span className="font-bold text-slate-900 mt-0.5 block">{opp.visa_sponsorship ? t('Provided', 'មាន') : t('Not Required / Local', 'មិនតម្រូវ / ក្នុងស្រុក')}</span>
              </div>
              <div>
                <span className="text-slate-400 block font-medium">{t('Source Portal', 'ប្រភព')}</span>
                <span className="font-bold text-blue-600 mt-0.5 block truncate">{opp.source_name}</span>
              </div>
            </div>

            {/* Description */}
            <div className="space-y-2">
              <h3 className="font-bold text-slate-900 text-sm">{t('Role & Opportunity Description', 'ការពិពណ៌នាតួនាទី & ឱកាស')}</h3>
              <p className="whitespace-pre-line text-slate-600">{opp.description}</p>
            </div>

            {/* Requirements */}
            {opp.requirements && (
              <div className="space-y-2">
                <h3 className="font-bold text-slate-900 text-sm">{t('Eligibility & Key Requirements', 'លក្ខខណ្ឌ & តម្រូវការសំខាន់ៗ')}</h3>
                <p className="whitespace-pre-line text-slate-600">{opp.requirements}</p>
              </div>
            )}

            {/* Local Benefits */}
            {opp.local_benefits && (
              <div className="space-y-2">
                <h3 className="font-bold text-slate-900 text-sm">{t('Institutional & Local Benefits', 'អត្ថប្រយោជន៍ពីស្ថាប័ន & ក្នុងស្រុក')}</h3>
                <div className="p-3.5 rounded-xl bg-blue-50/60 border border-blue-200/80 text-blue-900 font-medium">
                  {opp.local_benefits}
                </div>
              </div>
            )}

            {/* Skills */}
            {skillsList.length > 0 && (
              <div className="space-y-2">
                <h3 className="font-bold text-slate-900 text-sm">{t('Target Skills & Technical Competencies', 'ជំនាញគោលដៅ & សមត្ថភាពបច្ចេកទេស')}</h3>
                <div className="flex flex-wrap gap-1.5">
                  {skillsList.map((skill, idx) => (
                    <span
                      key={idx}
                      className="px-3 py-1 rounded-xl bg-slate-100 text-slate-800 font-semibold border border-slate-200/80"
                    >
                      {skill}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Action Bar */}
            <div className="pt-6 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-4">
              <span className="text-[0.75rem] text-slate-400">
                {t('Original listing crawled on', 'ឱកាសដើមត្រូវបានប្រមូលនៅថ្ងៃ')} {new Date(opp.created_at).toLocaleDateString(dateLocale(language))}
              </span>

              {(() => {
                const externalHref = safeExternalUrl(opp.source_url);
                if (!externalHref) return null;
                return (
                  <a
                    href={externalHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full sm:w-auto px-6 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold shadow-md flex items-center justify-center space-x-2 transition-all"
                  >
                    <span>{t('Apply on Official Website', 'ដាក់ពាក្យនៅគេហទំព័រផ្លូវការ')}</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                );
              })()}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
