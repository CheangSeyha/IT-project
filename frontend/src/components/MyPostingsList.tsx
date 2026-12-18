'use client';

import React from 'react';
import Link from 'next/link';
import { AlertTriangle, Building2, ExternalLink, Inbox, MapPin, Pencil, Plus, RotateCw, Trash2 } from 'lucide-react';
import type { ReviewStatus } from '@/types';
import { Opportunity } from '@/types';
import { timeAgo } from '@/lib/utils';
import { deadlineInfo } from '@/lib/deadline';
import { useLanguage, categoryLabel } from '@/lib/i18n';
import { Badge, Button, EmptyState, buttonClasses } from '@/components/ui';
import type { BadgeTone } from '@/components/ui';

export type LoadState = 'loading' | 'error' | 'ready';

const REVIEW_BADGE: Record<ReviewStatus, { tone: BadgeTone; en: string; km: string }> = {
  pending: { tone: 'accent', en: 'Waiting for admin review', km: 'កំពុងរង់ចាំអ្នកគ្រប់គ្រងពិនិត្យ' },
  approved: { tone: 'success', en: 'Live', km: 'កំពុងបង្ហាញ' },
  rejected: { tone: 'danger', en: 'Not approved', km: 'មិនត្រូវបានអនុម័ត' },
};

interface MyPostingsListProps {
  postings: Opportunity[];
  state: LoadState;
  errorMessage?: string;
  onRetry: () => void;
  onCreate: () => void;
  onEdit: (opp: Opportunity) => void;
  onDelete: (opp: Opportunity) => void;
  title?: string;
  subtitle?: string;
}

/** Only the listings I posted, with View, Edit and Delete, plus loading, error and empty states. */
export const MyPostingsList: React.FC<MyPostingsListProps> = ({
  postings,
  state,
  errorMessage,
  onRetry,
  onCreate,
  onEdit,
  onDelete,
  title,
  subtitle,
}) => {
  const { t, language } = useLanguage();

  if (state === 'loading') {
    return (
      <ul className="space-y-3" aria-busy="true" aria-label={t('Loading your postings', 'កំពុងផ្ទុកការបង្ហោះរបស់អ្នក')}>
        {[0, 1, 2].map(i => (
          <li key={i} className="p-4 rounded-2xl border border-line bg-surface space-y-2.5 animate-pulse">
            <div className="h-4 w-20 rounded bg-neutral-200" />
            <div className="h-5 w-2/3 rounded bg-neutral-200" />
            <div className="h-4 w-1/3 rounded bg-neutral-100" />
          </li>
        ))}
      </ul>
    );
  }

  if (state === 'error') {
    return (
      <EmptyState
        icon={AlertTriangle}
        title={errorMessage || t("Couldn't load. Check your connection.", 'មិនអាចផ្ទុកបានទេ។ សូមពិនិត្យការតភ្ជាប់។')}
        action={
          <Button variant="secondary" onClick={onRetry}>
            <RotateCw className="w-4 h-4" />
            {t('Try again', 'ព្យាយាមម្តងទៀត')}
          </Button>
        }
      />
    );
  }

  if (postings.length === 0) {
    return (
      <EmptyState
        icon={Inbox}
        title={t("You haven't posted anything yet", 'អ្នកមិនទាន់បានបង្ហោះអ្វីនៅឡើយទេ')}
        description={t(
          'Post a job, internship, scholarship or seminar. Students see it in Explore after an admin approves it.',
          'បង្ហោះការងារ កម្មសិក្សា អាហារូបករណ៍ ឬសិក្ខាសាលា។ សិស្សនឹងឃើញវាក្នុងទំព័រស្វែងរក បន្ទាប់ពីអ្នកគ្រប់គ្រងអនុម័ត។'
        )}
        action={
          <Button onClick={onCreate}>
            <Plus className="w-4 h-4" />
            {t('Post your first opportunity', 'បង្ហោះឱកាសដំបូងរបស់អ្នក')}
          </Button>
        }
      />
    );
  }

  return (
    <section aria-label={title ?? t('My postings', 'ការបង្ហោះរបស់ខ្ញុំ')} className="space-y-3">
      {(title || subtitle) && (
        <div>
          {title && <h2 className="text-lg font-semibold text-ink">{title}</h2>}
          {subtitle && <p className="text-sm text-muted">{subtitle}</p>}
        </div>
      )}
      <ul className="space-y-3">
        {postings.map(opp => {
          const d = deadlineInfo(opp.deadline, language);
          const tone: BadgeTone = !d ? 'neutral' : d.closed ? 'neutral' : d.urgent ? 'danger' : d.closingSoon ? 'accent' : 'neutral';
          const review = REVIEW_BADGE[opp.review_status ?? 'approved'];
          return (
            <li
              key={opp.id}
              className="p-4 sm:p-5 rounded-2xl border border-line bg-surface flex flex-col md:flex-row md:items-center justify-between gap-4"
            >
              <div className="min-w-0 space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone={review.tone}>{t(review.en, review.km)}</Badge>
                  <Badge tone="primary">{categoryLabel(opp.category, language)}</Badge>
                  {d && (
                    <Badge tone={tone}>
                      {d.closed ? `${t('Closed', 'បានបិទ')}: ${d.date}` : `${d.label} · ${d.date}`}
                    </Badge>
                  )}
                </div>
                <h3 className="text-base font-semibold text-ink break-words">{opp.title}</h3>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted">
                  <span className="inline-flex items-center gap-1.5">
                    <Building2 className="w-4 h-4" aria-hidden />
                    {opp.organization}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <MapPin className="w-4 h-4" aria-hidden />
                    {opp.province_city || opp.country}
                  </span>
                </div>
                <p className="text-xs text-muted">
                  {t('Posted by you', 'បង្ហោះដោយអ្នក')} · {timeAgo(opp.created_at, undefined, language)}
                </p>
                {opp.review_status === 'pending' && (
                  <p className="text-xs text-muted">
                    {t('Students will see it once an admin approves it.', 'សិស្សនឹងឃើញវា នៅពេលអ្នកគ្រប់គ្រងអនុម័ត។')}
                  </p>
                )}
                {opp.review_status === 'rejected' && (
                  <p className="text-sm text-danger-700 bg-danger-50 rounded-lg px-3 py-2">
                    <span className="font-semibold">{t('Admin: ', 'អ្នកគ្រប់គ្រង៖ ')}</span>
                    {opp.review_note}{' '}
                    <span className="text-muted">{t('Edit the post to send it again.', 'កែសម្រួលការបង្ហោះ ដើម្បីផ្ញើម្តងទៀត។')}</span>
                  </p>
                )}
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <Link href={`/opportunities/${opp.id}`} className={buttonClasses('ghost', 'sm')}>
                  <ExternalLink className="w-4 h-4" />
                  {t('View', 'មើល')}
                </Link>
                <Button variant="secondary" size="sm" onClick={() => onEdit(opp)}>
                  <Pencil className="w-4 h-4" />
                  {t('Edit', 'កែសម្រួល')}
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => onDelete(opp)}
                  className="text-danger-700 hover:bg-danger-50 hover:text-danger-700"
                >
                  <Trash2 className="w-4 h-4" />
                  {t('Delete', 'លុប')}
                </Button>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
};
