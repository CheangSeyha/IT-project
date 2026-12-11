'use client';

import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Opportunity } from '@/types';
import { deleteOpportunity, fetchMyOpportunities } from '@/services/api';
import { useLanguage } from '@/lib/i18n';
import type { LoadState } from '@/components/MyPostingsList';

/**
 * The signed-in poster's own listings (GET /opportunities/mine), with the edit and delete state
 * the teacher and staff workspaces share. Delete only removes the row after the server agrees.
 */
export function useMyPostings() {
  const { t } = useLanguage();
  const [postings, setPostings] = useState<Opportunity[]>([]);
  const [state, setState] = useState<LoadState>('loading');
  const [error, setError] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Opportunity | null>(null);
  const [deleting, setDeleting] = useState<Opportunity | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  const load = useCallback(async () => {
    setState('loading');
    setError('');
    try {
      setPostings(await fetchMyOpportunities());
      setState('ready');
    } catch (err) {
      setError(err instanceof Error ? err.message : '');
      setState('error');
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const openNew = useCallback(() => {
    setEditing(null);
    setFormOpen(true);
  }, []);

  const openEdit = useCallback((opp: Opportunity) => {
    setEditing(opp);
    setFormOpen(true);
  }, []);

  const closeForm = useCallback(() => {
    setFormOpen(false);
    setEditing(null);
  }, []);

  const added = useCallback((opp: Opportunity) => setPostings(prev => [opp, ...prev]), []);
  const updated = useCallback((opp: Opportunity) => setPostings(prev => prev.map(p => (p.id === opp.id ? opp : p))), []);

  const confirmDelete = useCallback(async () => {
    if (!deleting) return;
    setDeleteBusy(true);
    try {
      await deleteOpportunity(deleting.id);
      setPostings(prev => prev.filter(p => p.id !== deleting.id));
      toast.success(t('Posting deleted', 'បានលុបការបង្ហោះ'));
      setDeleting(null);
    } catch (err) {
      toast.error(t("Couldn't delete this posting", 'មិនអាចលុបការបង្ហោះនេះបានទេ'), {
        description: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setDeleteBusy(false);
    }
  }, [deleting, t]);

  return {
    postings,
    state,
    error,
    reload: load,
    formOpen,
    editing,
    openNew,
    openEdit,
    closeForm,
    added,
    updated,
    deleting,
    deleteBusy,
    askDelete: setDeleting,
    cancelDelete: () => !deleteBusy && setDeleting(null),
    confirmDelete,
  };
}
