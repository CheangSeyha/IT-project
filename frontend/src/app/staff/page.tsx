'use client';

import React, { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import { toast } from 'sonner';
import {
  ShieldCheck,
  BarChart3,
  Plus,
  ArrowLeft,
  FileCheck2,
  Search,
  Lock,
  Briefcase,
  GraduationCap,
} from 'lucide-react';
import { Opportunity, FilterState, User } from '@/types';
import { fetchOpportunities, deleteOpportunity, getStoredUser } from '@/services/api';
import { Navbar } from '@/components/Navbar';
import { StaffAnalyticsView } from '@/components/StaffAnalyticsView';
import { StaffPostModal } from '@/components/StaffPostModal';
import { MyPostingsList, LoadState } from '@/components/MyPostingsList';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { RoleGuard } from '@/components/RoleGuard';
import { useLanguage } from '@/lib/i18n';

export default function StaffPage() {
  const [authChecked, setAuthChecked] = useState(false);
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [activeTab, setActiveTab] = useState<'analytics' | 'postings'>('analytics');
  const [showPostModal, setShowPostModal] = useState(false);
  const [institutionalOpps, setInstitutionalOpps] = useState<Opportunity[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');

  useEffect(() => {
    const user = getStoredUser();
    setCurrentUser(user);
    setAuthChecked(true);
    if (user && (user.role === 'staff' || user.role === 'admin')) {
      fetchOpportunities({ verifiedOnly: true } as Partial<FilterState> as FilterState)
        .then((res) => {
          if (res && res.items) {
            setInstitutionalOpps(res.items.filter((o) => o.is_verified));
          }
        })
        .catch(() => {});
    }
  }, []);

  const filteredOpps = useMemo(() => {
    const q = searchQuery.toLowerCase();
    return institutionalOpps.filter((o) => {
      const matchesCat = categoryFilter === 'all' || o.category === categoryFilter;
      const matchesSearch =
        !q ||
        o.title.toLowerCase().includes(q) ||
        o.organization.toLowerCase().includes(q);
      return matchesCat && matchesSearch;
    });
  }, [institutionalOpps, categoryFilter, searchQuery]);

  const handleAddOpportunity = (newOpp: Opportunity) => {
    setInstitutionalOpps((prev) => [newOpp, ...prev]);
    toast.success('Verified Institutional Opportunity Published!', {
      description: `${newOpp.title} is now live in the public catalog.`,
    });
  };

  const handleDeletePosting = async (id: number) => {
    setInstitutionalOpps((prev) => prev.filter((o) => o.id !== id));
    try {
      await deleteOpportunity(id);
      toast.success('Posting deleted from database');
    } catch {
      toast.error('Failed to delete posting on server');
    }
  };

  if (!authChecked) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <div className="w-7 h-7 rounded-full border-2 border-emerald-600 border-t-transparent animate-spin" />
      </div>
    );
  }

  if (!currentUser || (currentUser.role !== 'staff' && currentUser.role !== 'admin')) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col font-sans text-slate-900">
        <Navbar />
        <div className="flex-1 flex items-center justify-center p-4">
          <div className="max-w-md w-full bg-white rounded-3xl border border-slate-200 shadow-xl p-8 text-center space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center justify-center mx-auto">
              <Lock className="w-5 h-5" />
            </div>
            <h1 className="text-lg font-black text-slate-900">Career Staff Access Required</h1>
            <p className="text-xs text-slate-500 leading-relaxed">
              {currentUser
                ? `Signed in as ${currentUser.full_name} (${currentUser.role.toUpperCase()}). This portal is restricted to Career Staff and Administrators.`
                : 'Please sign in with a Career Staff account to post verified opportunities and view engagement analytics.'}
            </p>
            <div className="flex gap-2 pt-2">
              <Link
                href="/login?redirect=/staff"
                className="flex-1 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold"
              >
                Sign In
              </Link>
              <Link
                href="/"
                className="flex-1 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold"
              >
                Back to Catalog
              </Link>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col font-sans text-slate-900">
      <Navbar />

      <main className="max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-8 space-y-6 flex-1">
        {/* Header & Role Capabilities Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-4 border-b border-slate-200">
          <div className="flex items-center space-x-3">
            <Link
              href="/"
              className="p-2 rounded-xl bg-white border border-slate-200 text-slate-500 hover:text-slate-900 shadow-2xs hover:bg-slate-50 transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
            </Link>
            <div>
              <div className="flex items-center space-x-2">
                <div className="p-1.5 rounded-lg bg-emerald-100 text-emerald-700">
                  <ShieldCheck className="w-4 h-4" />
                </div>
                <h1 className="text-xl font-black text-slate-900 tracking-tight">Career Officer Portal</h1>
                <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold uppercase">
                  {currentUser.role}
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Publish verified institutional listings and monitor student engagement metrics.
              </p>
            </div>
          </div>

          <button
            onClick={openCreate}
            className="px-4 py-2 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white rounded-xl text-xs font-bold shadow-md shadow-emerald-600/20 flex items-center space-x-2 transition-all self-start sm:self-auto"
          >
            <Plus className="w-4 h-4" />
            <span>{t('Post Verified Opportunity', 'បង្ហោះឱកាសដែលបានផ្ទៀងផ្ទាត់')}</span>
          </button>
        </div>

        {/* Summary KPI Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-2xs">
            <span className="text-[11px] font-semibold text-slate-500 block">Verified Postings</span>
            <span className="text-xl font-black text-emerald-700 mt-0.5 block">
              {institutionalOpps.length}
            </span>
          </div>
          <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-2xs">
            <span className="text-[11px] font-semibold text-slate-500 flex items-center space-x-1">
              <Briefcase className="w-3 h-3 text-blue-600" />
              <span>Jobs & Internships</span>
            </span>
            <span className="text-xl font-black text-slate-900 mt-0.5 block">
              {institutionalOpps.filter((o) => o.category === 'job' || o.category === 'internship').length}
            </span>
          </div>
          <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-2xs">
            <span className="text-[11px] font-semibold text-slate-500 flex items-center space-x-1">
              <GraduationCap className="w-3 h-3 text-amber-600" />
              <span>Scholarships</span>
            </span>
            <span className="text-xl font-black text-slate-900 mt-0.5 block">
              {institutionalOpps.filter((o) => o.category === 'scholarship').length}
            </span>
          </div>
          <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-2xs">
            <span className="text-[11px] font-semibold text-slate-500 block">Upskilling & Workshops</span>
            <span className="text-xl font-black text-slate-900 mt-0.5 block">
              {institutionalOpps.filter((o) => o.category === 'upskilling').length}
            </span>
          </div>
        </div>

        {/* Tab Navigation */}
        <div className="flex items-center space-x-2 bg-slate-200/70 p-1 rounded-2xl w-fit text-xs font-bold">
          <button
            onClick={() => setActiveTab('analytics')}
            className={`px-4 py-2 rounded-xl flex items-center space-x-2 transition-all ${
              activeTab === 'analytics'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <BarChart3 className="w-3.5 h-3.5 text-blue-600" />
            <span>{t('Engagement Analytics', 'ការវិភាគការចូលរួម')}</span>
          </button>

          <button
            onClick={() => setActiveTab('postings')}
            className={`px-4 py-2 rounded-xl flex items-center space-x-2 transition-all ${
              activeTab === 'postings'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <FileCheck2 className="w-3.5 h-3.5 text-emerald-600" />
            <span>{t('My Postings', 'ការបង្ហោះរបស់ខ្ញុំ')}{loadState === 'ready' ? ` (${myPostings.length})` : ''}</span>
          </button>
        </div>

        {/* Tab Content */}
        {activeTab === 'analytics' ? (
          <StaffAnalyticsView />
        ) : (
          <div className="space-y-4">
            <div className="bg-white rounded-3xl border border-slate-200/90 shadow-2xs overflow-hidden">
              <div className="p-5 border-b border-slate-100 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">Institutional Postings</h3>
                    <p className="text-[11px] text-slate-500">
                      Official career, internship, and scholarship listings
                    </p>
                  </div>
                  <div className="flex items-center space-x-2 w-full sm:w-72 bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5 text-xs">
                    <Search className="w-3.5 h-3.5 text-slate-400" />
                    <input
                      type="text"
                      placeholder="Search verified postings..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="bg-transparent text-slate-800 focus:outline-none w-full"
                    />
                  </div>
                </div>

                {/* Category Filter Pills */}
                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  {[
                    { id: 'all', label: 'All' },
                    { id: 'internship', label: 'Internship' },
                    { id: 'scholarship', label: 'Scholarship' },
                    { id: 'job', label: 'Job / Career' },
                    { id: 'upskilling', label: 'Upskilling' },
                    { id: 'school_work', label: 'School Work' },
                  ].map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setCategoryFilter(cat.id)}
                      className={`px-3 py-1 rounded-xl text-xs font-bold transition-colors ${
                        categoryFilter === cat.id
                          ? 'bg-slate-900 text-white'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                      }`}
                    >
                      {cat.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="divide-y divide-slate-100 text-xs">
                {filteredOpps.map((opp) => (
                  <div
                    key={opp.id}
                    className="p-4 hover:bg-slate-50/80 transition-colors flex flex-col md:flex-row md:items-center justify-between gap-3"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center space-x-2">
                        <span className="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-md bg-blue-50 text-blue-700">
                          {opp.category.replace('_', ' ')}
                        </span>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 flex items-center space-x-1">
                          <ShieldCheck className="w-3 h-3" />
                          <span>Verified Partner</span>
                        </span>
                        <span className="text-[11px] text-slate-400">
                          {opp.location_type === 'local' ? 'Cambodia' : 'International'}
                        </span>
                      </div>
                      <h4 className="font-extrabold text-slate-900 text-sm">{opp.title}</h4>
                      <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500">
                        <span className="flex items-center space-x-1">
                          <Building className="w-3 h-3 text-slate-400" />
                          <span>{opp.organization}</span>
                        </span>
                        <span className="flex items-center space-x-1">
                          <MapPin className="w-3 h-3 text-slate-400" />
                          <span>{opp.province_city || opp.country}</span>
                        </span>
                        {opp.deadline && (
                          <span className="flex items-center space-x-1 text-amber-700 font-semibold">
                            <Calendar className="w-3 h-3" />
                            <span>Deadline: {new Date(opp.deadline).toLocaleDateString()}</span>
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center space-x-2 self-end md:self-auto shrink-0">
                      <Link
                        href={`/opportunities/${opp.id}`}
                        className="px-3 py-1.5 rounded-xl border border-slate-200 hover:bg-white text-slate-700 font-semibold flex items-center space-x-1 transition-colors"
                      >
                        <ExternalLink className="w-3 h-3" />
                        <span>View</span>
                      </Link>
                      <button
                        onClick={() => handleDeletePosting(opp.id)}
                        className="p-1.5 rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors"
                        title="Delete listing"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}

                {filteredOpps.length === 0 && (
                  <div className="p-8 text-center text-slate-400">
                    No matching verified postings found.
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </main>

      <StaffPostModal
        isOpen={showPostModal}
        onClose={() => setShowPostModal(false)}
        onAddOpportunity={handleAddOpportunity}
        editing={editing}
        onUpdateOpportunity={handleUpdateOpportunity}
      />

      <ConfirmDialog
        isOpen={!!toDelete}
        title={t('Delete this listing?', 'លុបឱកាសនេះ?')}
        message={
          <>
            &lsquo;{toDelete?.title}&rsquo;{' '}
            {t("will be removed for everyone. This can't be undone.", 'នឹងត្រូវបានលុបសម្រាប់អ្នកទាំងអស់គ្នា។ មិនអាចត្រឡប់វិញបានទេ។')}
          </>
        }
        busy={deleting}
        onConfirm={confirmDelete}
        onCancel={() => setToDelete(null)}
      />
    </div>
  );
}

// Career staff, plus admins. The API enforces the same rule; this keeps others off a page that can't load for them.
export default function StaffPage() {
  return (
    <RoleGuard allow={['staff', 'admin']}>
      <StaffPortal />
    </RoleGuard>
  );
}
