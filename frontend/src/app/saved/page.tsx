'use client';

import React, { useMemo } from 'react';
import Link from 'next/link';
import { Bookmark, LogIn, Check, Circle } from 'lucide-react';
import type { Opportunity } from '@/types';
import { useLanguage } from '@/lib/i18n';
import { deadlineInfo } from '@/lib/deadline';
import { profileCompleteness } from '@/lib/profileOptions';
import { cn } from '@/lib/utils';
import { useOpportunityActions } from '@/hooks/useOpportunityActions';
import { Navbar } from '@/components/Navbar';
import { Footer } from '@/components/Footer';
import { OpportunityCard } from '@/components/OpportunityCard';
import { Card, CardHeader, EmptyState, PageHeader, Skeleton, buttonClasses } from '@/components/ui';

export default function SavedPage() {
  const { language, toggleLanguage, t } = useLanguage();
  const actions = useOpportunityActions();
  const { currentUser, loaded, bookmarked } = actions;

  // Newest save first (the server returns them that way; a save made on this page is appended).
  const saved = useMemo(() => [...bookmarked].reverse(), [bookmarked]);

  const upcoming = useMemo(
    () =>
      bookmarked
        .filter(o => o.deadline && !deadlineInfo(o.deadline).closed)
        .sort((a, b) => new Date(a.deadline as string).getTime() - new Date(b.deadline as string).getTime())
        .slice(0, 4),
    [bookmarked]
  );

  const completeness = profileCompleteness(currentUser);

  return (
    <div lang={language} className="min-h-screen flex flex-col bg-paper text-ink">
      <Navbar bookmarkCount={actions.savedCount} />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <PageHeader
          title={t('Saved', 'បានរក្សាទុក')}
          description={t(
            'The opportunities you saved, with their deadlines.',
            'ឱកាសដែលអ្នកបានរក្សាទុក ជាមួយថ្ងៃផុតកំណត់របស់វា។'
          )}
          actions={
            currentUser && (
              <Link href="/opportunities" className={buttonClasses('secondary')}>
                {t('Find more opportunities', 'ស្វែងរកឱកាសបន្ថែម')}
              </Link>
            )
          }
        />

        {!loaded ? (
          <div className="grid md:grid-cols-2 gap-4 mt-8">
            <Skeleton className="h-48" />
            <Skeleton className="h-48" />
          </div>
        ) : !currentUser ? (
          <EmptyState
            className="mt-8"
            icon={LogIn}
            title={t('Sign in to see your saved opportunities', 'ចូលគណនី ដើម្បីមើលឱកាសដែលអ្នកបានរក្សាទុក')}
            description={t(
              'Your saved listings are kept in your account, on every device.',
              'ឱកាសដែលបានរក្សាទុក ត្រូវបានរក្សាទុកក្នុងគណនីរបស់អ្នក នៅលើគ្រប់ឧបករណ៍។'
            )}
            action={
              <div className="flex flex-wrap justify-center gap-2">
                <Link href="/login?next=/saved" className={buttonClasses('primary')}>
                  {t('Sign in', 'ចូលគណនី')}
                </Link>
                <Link href="/login?mode=register&role=student" className={buttonClasses('secondary')}>
                  {t('Create account', 'បង្កើតគណនី')}
                </Link>
              </div>
            }
          />
        ) : !actions.isApplicant ? (
          <EmptyState
            className="mt-8"
            title={t('Saved is for student accounts', '“បានរក្សាទុក” សម្រាប់គណនីសិស្ស')}
            description={t('Your own listings are under My postings.', 'ឱកាសដែលអ្នកបានប្រកាស នៅក្នុង “ការប្រកាសរបស់ខ្ញុំ”។')}
            action={
              <Link href={currentUser.role === 'staff' ? '/staff' : currentUser.role === 'teacher' ? '/teacher' : '/admin'} className={buttonClasses('primary')}>
                {t('Go to my postings', 'ទៅការប្រកាសរបស់ខ្ញុំ')}
              </Link>
            }
          />
        ) : (
          <>
            {saved.length === 0 ? (
              <EmptyState
                className="mt-8"
                icon={Bookmark}
                title={t('Nothing saved yet', 'មិនទាន់មានអ្វីរក្សាទុកនៅឡើយទេ')}
                description={t(
                  'Tap the bookmark on any listing to keep it here.',
                  'ចុចសញ្ញាចំណាំលើឱកាសណាមួយ ដើម្បីរក្សាវាទុកនៅទីនេះ។'
                )}
                action={
                  <Link href="/opportunities" className={buttonClasses('primary')}>
                    {t('Explore opportunities', 'ស្វែងរកឱកាស')}
                  </Link>
                }
              />
            ) : (
              <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 mt-8">
                {saved.map(opp => (
                  <OpportunityCard
                    key={opp.id}
                    opportunity={actions.withBookmark(opp)}
                    onSelect={actions.openDetails}
                    onToggleBookmark={() => actions.toggleBookmark(opp)}
                    language={language}
                  />
                ))}
              </div>
            )}

            <div className="grid gap-6 md:grid-cols-2 py-8">
              <Card>
                <CardHeader title={t('Next deadlines', 'ថ្ងៃផុតកំណត់បន្ទាប់')} />
                {upcoming.length === 0 ? (
                  <p className="p-5 text-sm text-muted">
                    {t('None of your saved listings has a deadline coming up.', 'គ្មានឱកាសដែលបានរក្សាទុកណាមួយមានថ្ងៃផុតកំណត់ជិតមកដល់ទេ។')}
                  </p>
                ) : (
                  <ul className="divide-y divide-line">
                    {upcoming.map(opp => (
                      <DeadlineRow key={opp.id} opp={opp} onOpen={() => actions.openDetails(opp)} />
                    ))}
                  </ul>
                )}
              </Card>

              <Card className="p-5">
                <div className="flex items-baseline justify-between">
                  <h2 className="text-lg font-semibold">{t('Profile strength', 'ភាពពេញលេញនៃប្រវត្តិរូប')}</h2>
                  <span className="font-display text-2xl font-bold tabular-nums">{completeness.percent}%</span>
                </div>
                <p className="text-sm text-muted mt-1">
                  {t('A complete profile gives you match scores on every listing.', 'ប្រវត្តិរូបពេញលេញ ផ្តល់ពិន្ទុត្រូវគ្នាលើគ្រប់ឱកាស។')}
                </p>
                <ul className="mt-4 space-y-2 text-sm">
                  {completeness.parts.map(p => (
                    <li key={p.key} className={cn('flex items-center gap-2', p.done ? 'text-ink' : 'text-muted')}>
                      {p.done ? <Check className="w-4 h-4 text-success-600" aria-hidden /> : <Circle className="w-4 h-4" aria-hidden />}
                      {language === 'km' ? p.km : p.en}
                    </li>
                  ))}
                </ul>
                {completeness.percent < 100 && (
                  <Link href="/profile" className={buttonClasses('secondary', 'sm', 'mt-4')}>
                    {t('Complete my profile', 'បំពេញប្រវត្តិរូបរបស់ខ្ញុំ')}
                  </Link>
                )}
              </Card>
            </div>
          </>
        )}
      </main>

      {actions.modals}
      <Footer language={language} onLanguageToggle={toggleLanguage} />
    </div>
  );
}

function DeadlineRow({ opp, onOpen }: { opp: Opportunity; onOpen: () => void }) {
  const { language } = useLanguage();
  const info = deadlineInfo(opp.deadline, language);
  return (
    <li>
      <button type="button" onClick={onOpen} className="w-full flex items-center gap-4 px-5 py-3 text-left hover:bg-neutral-50">
        <span className="min-w-0 flex-1">
          <span className="block font-medium truncate">{opp.title}</span>
          <span className="block text-sm text-muted truncate">{opp.organization}</span>
        </span>
        <span
          className={cn(
            'shrink-0 text-sm font-semibold px-2 py-1 rounded-md tabular-nums',
            info.urgent ? 'bg-danger-50 text-danger-700' : 'bg-accent-100 text-ink'
          )}
        >
          {info.label}
        </span>
      </button>
    </li>
  );
}
