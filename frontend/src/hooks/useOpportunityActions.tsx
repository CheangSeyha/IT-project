'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import type { ApplicationStatus, Opportunity, User } from '@/types';
import { useLanguage } from '@/lib/i18n';
import {
  EmailNotVerifiedError,
  fetchBookmarks,
  fetchTrackedApplications,
  getStoredUser,
  needsEmailVerification,
  toggleBookmarkApi,
  updateApplicationTracker,
} from '@/services/api';
import { OpportunityModal } from '@/components/OpportunityModal';
import { AuthPromptModal } from '@/components/AuthPromptModal';
import { StudentApplyModal } from '@/components/StudentApplyModal';

/** Students (and "public applicant" accounts) bookmark, track and apply. Signed-out visitors are asked to sign in. */
export function isApplicant(user: User | null | undefined): boolean {
  return !user || user.role === 'student' || user.role === 'public';
}

/**
 * Everything a page needs to act on opportunity cards: the signed-in user, their bookmarks and
 * tracked applications, the handlers for bookmark / track / status / apply, and the modals.
 * One place, so the catalogue, My applications and Curated lists behave the same.
 */
export function useOpportunityActions() {
  const { t, language } = useLanguage();
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [trackers, setTrackers] = useState<Record<number, ApplicationStatus>>({});
  const [trackedOpportunities, setTrackedOpportunities] = useState<Opportunity[]>([]);
  const [bookmarked, setBookmarked] = useState<Opportunity[]>([]);
  const [loaded, setLoaded] = useState(false);

  const [selected, setSelected] = useState<Opportunity | null>(null);
  const [promptFor, setPromptFor] = useState<Opportunity | null>(null);
  const [applyFor, setApplyFor] = useState<Opportunity | null>(null);

  useEffect(() => {
    const user = getStoredUser();
    setCurrentUser(user);
    if (!user || !isApplicant(user)) {
      setLoaded(true);
      return;
    }
    Promise.all([
      fetchTrackedApplications()
        .then(({ statuses, opportunities }) => {
          setTrackers(statuses);
          setTrackedOpportunities(opportunities);
        })
        .catch((err: Error) => toast.error(err.message)),
      fetchBookmarks().then(setBookmarked).catch(() => {}),
    ]).finally(() => setLoaded(true));
  }, []);

  const bookmarkIds = useMemo(() => new Set(bookmarked.map(o => o.id)), [bookmarked]);

  /** The listing with is_bookmarked taken from the user's real bookmarks. */
  const withBookmark = useCallback(
    (opp: Opportunity): Opportunity => ({ ...opp, is_bookmarked: bookmarkIds.has(opp.id) }),
    [bookmarkIds]
  );

  // My applications shows tracked listings plus bookmarks; an untracked bookmark sits in "Saved".
  const pipelineStatuses = useMemo(() => {
    const statuses: Record<number, ApplicationStatus> = { ...trackers };
    bookmarkIds.forEach(id => {
      if (!(id in statuses)) statuses[id] = 'saved';
    });
    return statuses;
  }, [trackers, bookmarkIds]);

  const showVerifyEmailToast = useCallback(() => {
    toast.info(t('Verify your email first', 'សូមបញ្ជាក់អ៊ីមែលជាមុនសិន'), {
      description: t(
        'Bookmarks, application tracking and match scores open after you enter the code we emailed you.',
        'ការចំណាំ ការតាមដានពាក្យសុំ និងពិន្ទុផ្គូផ្គង នឹងបើកបន្ទាប់ពីអ្នកបញ្ចូលលេខកូដដែលយើងបានផ្ញើ។'
      ),
      action: { label: t('Verify now', 'បញ្ជាក់ឥឡូវ'), onClick: () => window.location.assign('/verify-email') },
    });
  }, [t]);

  /** True when the user may act; otherwise shows the right prompt (sign in / verify email). */
  const ensureCanAct = useCallback(
    (opp: Opportunity): boolean => {
      const user = currentUser ?? getStoredUser();
      if (!user) {
        setPromptFor(opp);
        return false;
      }
      if (!isApplicant(user)) {
        toast.info(t('Only student accounts can save and apply', 'មានតែគណនីសិស្សទេដែលអាចរក្សាទុក និងដាក់ពាក្យបាន'));
        return false;
      }
      if (needsEmailVerification(user)) {
        showVerifyEmailToast();
        return false;
      }
      return true;
    },
    [currentUser, t, showVerifyEmailToast]
  );

  const toggleBookmark = useCallback(
    async (opp: Opportunity) => {
      if (!ensureCanAct(opp)) return;
      const wasSaved = bookmarkIds.has(opp.id);
      const flip = (list: Opportunity[]) =>
        wasSaved ? list.filter(o => o.id !== opp.id) : [...list, { ...opp, is_bookmarked: true }];
      setBookmarked(flip);
      try {
        await toggleBookmarkApi(opp.id);
        if (wasSaved) toast.info(t('Removed from saved', 'បានដកចេញពីការរក្សាទុក'));
        else toast.success(t('Saved', 'បានរក្សាទុក'), { description: opp.title });
      } catch (err) {
        // Undo, so the screen matches the server.
        setBookmarked(list => (wasSaved ? [...list, { ...opp, is_bookmarked: true }] : list.filter(o => o.id !== opp.id)));
        if (err instanceof EmailNotVerifiedError) showVerifyEmailToast();
        else toast.error(t("Couldn't update your saved list. Try again.", 'មិនអាចធ្វើបច្ចុប្បន្នភាពបញ្ជីរក្សាទុកបានទេ។ សូមព្យាយាមម្តងទៀត។'));
      }
    },
    [ensureCanAct, bookmarkIds, t, showVerifyEmailToast]
  );

  const updateStatus = useCallback(
    async (opp: Opportunity, status: ApplicationStatus, { announce = false } = {}) => {
      if (!ensureCanAct(opp)) return;
      const before = trackers[opp.id];
      setTrackers(prev => ({ ...prev, [opp.id]: status }));
      setTrackedOpportunities(prev => (prev.some(o => o.id === opp.id) ? prev : [...prev, opp]));
      try {
        await updateApplicationTracker(opp.id, status);
        if (announce) {
          toast.success(t('Added to My applications', 'បានបន្ថែមទៅពាក្យសុំរបស់ខ្ញុំ'), {
            description: opp.title,
            action: { label: t('Open', 'បើក'), onClick: () => window.location.assign('/applications') },
          });
        }
      } catch (err) {
        setTrackers(prev => {
          const next = { ...prev };
          if (before) next[opp.id] = before;
          else delete next[opp.id];
          return next;
        });
        if (err instanceof EmailNotVerifiedError) showVerifyEmailToast();
        else toast.error(t("Couldn't update the application. Try again.", 'មិនអាចធ្វើបច្ចុប្បន្នភាពពាក្យសុំបានទេ។ សូមព្យាយាមម្តងទៀត។'));
      }
    },
    [ensureCanAct, trackers, t, showVerifyEmailToast]
  );

  /** "Track": start following a listing in My applications. */
  const track = useCallback((opp: Opportunity) => updateStatus(opp, trackers[opp.id] ?? 'saved', { announce: true }), [updateStatus, trackers]);

  const apply = useCallback(
    (opp: Opportunity) => {
      if (!ensureCanAct(opp)) return;
      setApplyFor(opp);
    },
    [ensureCanAct]
  );

  const applicant = isApplicant(currentUser);
  const selectedWithBookmark = selected ? withBookmark(selected) : null;

  const modals = (
    <>
      <OpportunityModal
        opportunity={selectedWithBookmark}
        onClose={() => setSelected(null)}
        onToggleBookmark={() => selected && toggleBookmark(selected)}
        onUpdateStatus={(id, status) => selected && selected.id === id && updateStatus(selected, status)}
        currentStatus={selected ? pipelineStatuses[selected.id] ?? 'saved' : 'saved'}
        onApply={apply}
        isApplied={selected ? trackers[selected.id] === 'applied' : false}
        showStudentActions={applicant}
        language={language}
      />
      <AuthPromptModal isOpen={!!promptFor} onClose={() => setPromptFor(null)} opportunity={promptFor} />
      <StudentApplyModal
        isOpen={!!applyFor}
        onClose={() => setApplyFor(null)}
        opportunity={applyFor}
        currentUser={currentUser}
        onApplicationSubmitted={id => {
          setTrackers(prev => ({ ...prev, [id]: 'applied' }));
          if (applyFor) setTrackedOpportunities(prev => (prev.some(o => o.id === id) ? prev : [...prev, applyFor]));
        }}
      />
    </>
  );

  return {
    currentUser,
    loaded,
    isApplicant: applicant,
    trackers,
    trackedOpportunities,
    bookmarked,
    bookmarkIds,
    pipelineStatuses,
    pipelineCount: Object.keys(pipelineStatuses).length,
    withBookmark,
    toggleBookmark,
    track,
    updateStatus,
    apply,
    openDetails: setSelected,
    modals,
  };
}
