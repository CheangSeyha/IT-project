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

function StaffPortal() {
  const [activeTab, setActiveTab] = useState<'analytics' | 'postings'>('analytics');
  const [showPostModal, setShowPostModal] = useState(false);
  const [editing, setEditing] = useState<Opportunity | null>(null);
  const [myPostings, setMyPostings] = useState<Opportunity[]>([]);
  const [loadState, setLoadState] = useState<LoadState>('loading');
  const [loadError, setLoadError] = useState('');
  const [toDelete, setToDelete] = useState<Opportunity | null>(null);
  const [deleting, setDeleting] = useState(false);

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
    toast.success('Verified Institutional Opportunity Published!', {
      description: `${newOpp.title} is now broadcasted to students and public search.`,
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
      toast.success('Listing deleted', { description: `"${toDelete.title}" was removed for everyone.` });
      setToDelete(null);
    } catch (err) {
      toast.error("Couldn't delete this listing", {
        description: err instanceof Error ? err.message : 'Check your connection and try again.',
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
                <h1 className="text-xl font-black text-slate-900 tracking-tight">Career Officer Portal</h1>
                <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold uppercase">
                  Staff Role
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Post verified institutional opportunities and monitor live student engagement metrics and search analytics.
              </p>
            </div>
          </div>

          {/* Action Button: Post Verified Opportunity */}
          <button
            onClick={openCreate}
            className="px-4 py-2 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white rounded-xl text-xs font-bold shadow-md shadow-emerald-600/20 flex items-center space-x-2 transition-all self-start sm:self-auto"
          >
            <Plus className="w-4 h-4" />
            <span>Post Verified Opportunity</span>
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
            <span>Engagement Analytics</span>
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
            <span>My Postings{loadState === 'ready' ? ` (${myPostings.length})` : ''}</span>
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
            subtitle="Official career, internship, and scholarship listings you posted"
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
        title="Delete this listing?"
        message={<>&lsquo;{toDelete?.title}&rsquo; will be removed for everyone. This can&apos;t be undone.</>}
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
