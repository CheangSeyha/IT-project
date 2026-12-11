'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Search } from 'lucide-react';
import type { Language, Opportunity } from '@/types';
import { catalogueHref } from '@/lib/catalogue';
import { deadlineInfo } from '@/lib/deadline';
import { cn } from '@/lib/utils';
import { Button, buttonClasses } from '@/components/ui';

interface HeroSectionProps {
  language?: Language;
  /** A few real listings with the nearest deadlines, shown as tickets. null while loading. */
  closingSoon?: Opportunity[] | null;
  /** Signed-in users see "Go to …" instead of the sign-up button. */
  signedIn?: boolean;
}

/**
 * Landing hero: one search box that opens the catalogue, and the listings closing soonest
 * as "deadline tickets", the same stub used on every card.
 */
export const HeroSection: React.FC<HeroSectionProps> = ({ language = 'en', closingSoon = null, signedIn = false }) => {
  const router = useRouter();
  const [query, setQuery] = useState('');
  const t = (en: string, km: string) => (language === 'km' ? km : en);

  return (
    <section className="bg-surface border-b border-line">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-20 grid lg:grid-cols-[1.15fr_1fr] gap-12 items-center">
        <div>
          <h1 className="text-4xl sm:text-[3.5rem] sm:leading-[1.05] font-bold text-ink max-w-xl">
            {t('Your next opportunity, before the deadline.', 'ឱកាសបន្ទាប់របស់អ្នក មុនថ្ងៃផុតកំណត់។')}
          </h1>
          <p className="mt-5 text-lg text-muted max-w-lg">
            {t(
              'Jobs, internships, scholarships and courses from Cambodia and abroad, gathered in one place. See what fits you and how many days you have left.',
              'ការងារ កម្មសិក្សា អាហារូបករណ៍ និងវគ្គសិក្សា ពីកម្ពុជា និងបរទេស នៅកន្លែងតែមួយ។ មើលថាអ្វីសមនឹងអ្នក និងនៅសល់ប៉ុន្មានថ្ងៃ។'
            )}
          </p>

          <form
            role="search"
            onSubmit={e => {
              e.preventDefault();
              router.push(catalogueHref({ searchQuery: query }));
            }}
            className="mt-8 flex gap-2 max-w-xl"
          >
            <div className="relative flex-1">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-5 h-5 text-muted" aria-hidden />
              <input
                type="search"
                value={query}
                onChange={e => setQuery(e.target.value)}
                aria-label={t('Search opportunities', 'ស្វែងរកឱកាស')}
                placeholder={t('Job title, skill or country', 'មុខតំណែង ជំនាញ ឬប្រទេស')}
                className="w-full h-12 pl-11 pr-3 rounded-lg border border-neutral-300 bg-surface text-base placeholder:text-neutral-400 focus:outline-none focus:border-primary-600 focus:ring-2 focus:ring-primary-600/20"
              />
            </div>
            <Button type="submit" size="lg">
              {t('Search', 'ស្វែងរក')}
            </Button>
          </form>

          <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
            {signedIn ? (
              <Link href="/opportunities" className="font-semibold text-primary-700 hover:underline underline-offset-4">
                {t('Browse all opportunities', 'មើលឱកាសទាំងអស់')}
              </Link>
            ) : (
              <>
                <Link href="/login?mode=register&role=student" className={buttonClasses('secondary', 'md')}>
                  {t('Create a free student account', 'បង្កើតគណនីសិស្សឥតគិតថ្លៃ')}
                </Link>
                <Link href="/opportunities" className="font-semibold text-primary-700 hover:underline underline-offset-4">
                  {t('Browse without an account', 'មើលដោយមិនចាំបាច់មានគណនី')}
                </Link>
              </>
            )}
          </div>
        </div>

        {/* Closing soon: real listings as tickets */}
        <div>
          <h2 className="text-base font-semibold text-ink mb-3">{t('Closing soon', 'ជិតផុតកំណត់')}</h2>
          <ul className="space-y-3">
            {closingSoon === null ? (
              Array.from({ length: 3 }, (_, i) => (
                <li key={i} aria-hidden className="h-[5.5rem] rounded-2xl border border-line bg-neutral-50 animate-pulse" />
              ))
            ) : closingSoon.length === 0 ? (
              <li className="rounded-2xl border border-dashed border-neutral-300 px-4 py-6 text-muted">
                {t('Nothing closes in the next 14 days. Browse everything that is open.', 'គ្មានអ្វីបិទក្នុង ១៤ ថ្ងៃខាងមុខទេ។ មើលឱកាសទាំងអស់ដែលកំពុងបើក។')}
              </li>
            ) : (
              closingSoon.slice(0, 3).map((opp, i) => <TicketRow key={opp.id} opp={opp} language={language} tilt={i} />)
            )}
          </ul>
          <Link
            href={catalogueHref({ closingSoonOnly: true })}
            className="inline-block mt-4 text-sm font-semibold text-primary-700 hover:underline underline-offset-4"
          >
            {t('See everything closing in the next 14 days', 'មើលទាំងអស់ដែលបិទក្នុង ១៤ ថ្ងៃខាងមុខ')}
          </Link>
        </div>
      </div>
    </section>
  );
};

function TicketRow({ opp, language, tilt }: { opp: Opportunity; language: Language; tilt: number }) {
  const info = deadlineInfo(opp.deadline, language);
  return (
    <li
      className={cn(
        'flex rounded-2xl border border-line bg-surface overflow-hidden',
        // A slight offset makes the three read as a stack of real tickets.
        tilt === 1 && 'sm:ml-6',
        tilt === 2 && 'sm:ml-3'
      )}
    >
      <Link href={`/opportunities/${opp.id}`} className="flex-1 min-w-0 px-4 py-3 hover:bg-neutral-50">
        <p className="text-xs text-muted truncate">{opp.organization}</p>
        <p className="font-semibold text-ink leading-snug line-clamp-2">{opp.title}</p>
      </Link>
      <div
        className={cn(
          'w-24 shrink-0 border-l-2 border-dashed border-line flex flex-col items-center justify-center text-center px-2',
          info.urgent ? 'bg-danger-50 text-danger-700' : 'bg-accent-100 text-ink'
        )}
      >
        {info.days && info.days > 0 ? (
          <>
            <span className="font-display text-2xl font-bold leading-none tabular-nums">{info.days}</span>
            <span className="text-xs font-medium mt-1">{language === 'km' ? 'ថ្ងៃទៀត' : info.days === 1 ? 'day left' : 'days left'}</span>
          </>
        ) : (
          <span className="font-display text-base font-bold">{info.label}</span>
        )}
      </div>
    </li>
  );
}
