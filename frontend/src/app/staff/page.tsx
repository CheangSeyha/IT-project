'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { toast } from 'sonner';
import {
  ShieldCheck,
  BarChart3,
  Plus,
  ArrowLeft,
  FileCheck2,
} from 'lucide-react';
import { Opportunity } from '@/types';
import { fetchMyOpportunities, deleteOpportunity } from '@/services/api';
import { Navbar } from '@/components/Navbar';
import { StaffAnalyticsView } from '@/components/StaffAnalyticsView';
import { StaffPostModal } from '@/components/StaffPostModal';
import { MyPostingsList, LoadState } from '@/components/MyPostingsList';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { RoleGuard } from '@/components/RoleGuard';
import { useLanguage } from '@/lib/i18n';

function StaffPortal() {
  const [activeTab, setActiveTab] = useState<'analytics' | 'postings'>('analytics');
  const [showPostModal, setShowPostModal] = useState(false);
  const [editing, setEditing] = useState<Opportunity | null>(null);
  const [myPostings, setMyPostings] = useState<Opportunity[]>([]);
  const [loadState, setLoadState] = useState<LoadState>('loading');
  const [loadError, setLoadError] = useState('');
  const [toDelete, setToDelete] = useState<Opportunity | null>(null);
  const [deleting, setDeleting] = useState(false);
  const { t } = useLanguage();

  const loadMyPostings = useCallback(async () => {
    setLoadState('loading');
    try {
      setMyPostings(await fetchMyOpportunities());
      setLoadState('ready');
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : '');
      setLoadState('error');
    }
  }, []);

  useEffect(() => {
    loadMyPostings();
  }, [loadMyPostings]);

  const openCreate = () => {
    setEditing(null);
    setShowPostModal(true);
  };

  const openEdit = (opp: Opportunity) => {
    setEditing(opp);
    setShowPostModal(true);
  };

  const handleAddOpportunity = (newOpp: Opportunity) => {
    setMyPostings(prev => [newOpp, ...prev]);
    setActiveTab('postings');
    toast.success(t('Verified Institutional Opportunity Published!', 'បានផ្សព្វផ្សាយឱកាសដែលបានផ្ទៀងផ្ទាត់ដោយស្ថាប័ន!'), {
      description: t(
        `${newOpp.title} is now broadcasted to students and public search.`,
        `${newOpp.title} ត្រូវបានផ្សព្វផ្សាយទៅកាន់សិស្ស និងការស្វែងរកសាធារណៈ។`
      ),
    });
  };

  const handleUpdateOpportunity = (updated: Opportunity) => {
    setMyPostings(prev => prev.map(o => (o.id === updated.id ? updated : o)));
  };

  const confirmDelete = async () => {
    if (!toDelete) return;
    setDeleting(true);
    try {
      await deleteOpportunity(toDelete.id);
      setMyPostings(prev => prev.filter(o => o.id !== toDelete.id));
      toast.success(t('Listing deleted', 'បានលុបឱកាស'), { description: t(`"${toDelete.title}" was removed for everyone.`, `"${toDelete.title}" ត្រូវបានលុបសម្រាប់អ្នកទាំងអស់គ្នា។`) });
      setToDelete(null);
    } catch (err) {
      toast.error(t('Couldn\'t delete this listing', 'មិនអាចលុបឱកាសនេះបានទេ'), {
        description: err instanceof Error ? err.message : t('Check your connection and try again.', 'សូមពិនិត្យការតភ្ជាប់ ហើយព្យាយាមម្តងទៀត។'),
      });
    } finally {
      setDeleting(false);
    }
  };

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
                <h1 className="text-xl font-black text-slate-900 tracking-tight">{t('Career Officer Portal', 'ផ្ទាំងមន្ត្រីការងារ')}</h1>
                <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[0.7rem] font-bold uppercase">
                  {t('Staff Role', 'តួនាទីបុគ្គលិក')}
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                {t('Post verified institutional opportunities and monitor live student engagement metrics and search analytics.', 'បង្ហោះឱកាសដែលបានផ្ទៀងផ្ទាត់ដោយស្ថាប័ន និងតាមដានស្ថិតិការចូលរួម និងការស្វែងរករបស់សិស្ស។')}
              </p>
            </div>
          </div>

          {/* Action Button: Post Verified Opportunity */}
          <button
            onClick={openCreate}
            className="px-4 py-2 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white rounded-xl text-xs font-bold shadow-md shadow-emerald-600/20 flex items-center space-x-2 transition-all self-start sm:self-auto"
          >
            <Plus className="w-4 h-4" />
            <span>{t('Post Verified Opportunity', 'បង្ហោះឱកាសដែលបានផ្ទៀងផ្ទាត់')}</span>
          </button>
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
          <div>
            <StaffAnalyticsView />
          </div>
        ) : (
          <MyPostingsList
            postings={myPostings}
            state={loadState}
            errorMessage={loadError}
            onRetry={loadMyPostings}
            onCreate={openCreate}
            onEdit={openEdit}
            onDelete={setToDelete}
            subtitle={t('Official career, internship, and scholarship listings you posted', 'ការងារ កម្មសិក្សា និងអាហារូបករណ៍ផ្លូវការដែលអ្នកបានបង្ហោះ')}
          />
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
