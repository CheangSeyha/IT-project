'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import type { Opportunity, User } from '@/types';
import { useLanguage } from '@/lib/i18n';
import {
  EmailNotVerifiedError,
  fetchBookmarks,
  getStoredUser,
  needsEmailVerification,
  toggleBookmarkApi,
} from '@/services/api';
import { OpportunityModal } from '@/components/OpportunityModal';
import { AuthPromptModal } from '@/components/AuthPromptModal';

/** Students (and "public applicant" accounts) save listings. Signed-out visitors are asked to sign in. */
export function isApplicant(user: User | null | undefined): boolean {
  return !user || user.role === 'student' || user.role === 'public';
}

/**
 * Everything a page needs to act on opportunity cards: the signed-in user, their saved listings,
 * the save handler and the modals. One place, so the catalogue and Saved behave the same.
 */
export function useOpportunityActions() {
  const { t, language } = useLanguage();
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [bookmarked, setBookmarked] = useState<Opportunity[]>([]);
  const [loaded, setLoaded] = useState(false);

  const [selected, setSelected] = useState<Opportunity | null>(null);
  const [promptFor, setPromptFor] = useState<Opportunity | null>(null);

  useEffect(() => {
    const user = getStoredUser();
    setCurrentUser(user);
    if (!user || !isApplicant(user)) {
      setLoaded(true);
      return;
    }
    fetchBookmarks()
      .then(setBookmarked)
      .catch(() => {})
      .finally(() => setLoaded(true));
  }, []);

  const bookmarkIds = useMemo(() => new Set(bookmarked.map(o => o.id)), [bookmarked]);

  /** The listing with is_bookmarked taken from the user's real bookmarks. */
  const withBookmark = useCallback(
    (opp: Opportunity): Opportunity => ({ ...opp, is_bookmarked: bookmarkIds.has(opp.id) }),
    [bookmarkIds]
  );

  const showVerifyEmailToast = useCallback(() => {
    toast.info(t('Verify your email first', 'សូមបញ្ជាក់អ៊ីមែលជាមុនសិន'), {
      description: t(
        'Saving listings and match scores open after you enter the code we emailed you.',
        'ការរក្សាទុកឱកាស និងពិន្ទុផ្គូផ្គង នឹងបើកបន្ទាប់ពីអ្នកបញ្ចូលលេខកូដដែលយើងបានផ្ញើ។'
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
        toast.info(t('Only student accounts can save listings', 'មានតែគណនីសិស្សទេដែលអាចរក្សាទុកឱកាសបាន'));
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
        else
          toast.success(t('Saved', 'បានរក្សាទុក'), {
            description: opp.title,
            action: { label: t('Open', 'បើក'), onClick: () => window.location.assign('/saved') },
          });
      } catch (err) {
        // Undo, so the screen matches the server.
        setBookmarked(list => (wasSaved ? [...list, { ...opp, is_bookmarked: true }] : list.filter(o => o.id !== opp.id)));
        if (err instanceof EmailNotVerifiedError) showVerifyEmailToast();
        else toast.error(t("Couldn't update your saved list. Try again.", 'មិនអាចធ្វើបច្ចុប្បន្នភាពបញ្ជីរក្សាទុកបានទេ។ សូមព្យាយាមម្តងទៀត។'));
      }
    },
    [ensureCanAct, bookmarkIds, t, showVerifyEmailToast]
  );

  const applicant = isApplicant(currentUser);
  const selectedWithBookmark = selected ? withBookmark(selected) : null;

  const modals = (
    <>
      <OpportunityModal
        opportunity={selectedWithBookmark}
        onClose={() => setSelected(null)}
        onToggleBookmark={() => selected && toggleBookmark(selected)}
        language={language}
      />
      <AuthPromptModal isOpen={!!promptFor} onClose={() => setPromptFor(null)} opportunity={promptFor} />
    </>
  );

  return {
    currentUser,
    loaded,
    isApplicant: applicant,
    bookmarked,
    bookmarkIds,
    savedCount: bookmarked.length,
    withBookmark,
    toggleBookmark,
    openDetails: setSelected,
    modals,
  };
}
