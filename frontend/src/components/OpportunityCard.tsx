'use client';

import React, { useState } from 'react';
import { toast } from 'sonner';
import { Opportunity, Language, OpportunityCategory } from '@/types';
import { MatchBadge } from '@/components/MatchBadge';
import { Badge, BadgeTone } from '@/components/ui';
import { categoryLabel, workFormatLabel } from '@/lib/i18n';
import { deadlineInfo } from '@/lib/deadline';
import { cn } from '@/lib/utils';
import { Bookmark, BadgeCheck, Share2, Check, MapPin, Globe } from 'lucide-react';

interface OpportunityCardProps {
  opportunity: Opportunity;
  onSelect: (opp: Opportunity) => void;
  onToggleBookmark: (id: number) => void;
  onTrack?: (opp: Opportunity) => void;
  onApply?: (opp: Opportunity) => void;
  isApplied?: boolean;
  /** Already in My applications: Track becomes "Tracked". */
  isTracked?: boolean;
  /** Save / Track / Apply are for students and visitors (who get a sign-in prompt), not teachers or staff. */
  showStudentActions?: boolean;
  language?: Language;
}

const CATEGORY_TONE: Record<OpportunityCategory, BadgeTone> = {
  job: 'primary',
  internship: 'staff',
  scholarship: 'accent',
  upskilling: 'success',
  school_work: 'teacher',
};

export const OpportunityCard: React.FC<OpportunityCardProps> = ({
  opportunity,
  onSelect,
  onToggleBookmark,
  onTrack,
  onApply,
  isApplied = false,
  isTracked = false,
  showStudentActions = true,
  language = 'en',
}) => {
  const [copied, setCopied] = useState(false);
  const km = language === 'km';
  const t = (en: string, kh: string) => (km ? kh : en);
  const deadline = deadlineInfo(opportunity.deadline, language);

  const initials =
    opportunity.organization
      .split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map(w => w[0])
      .join('')
      .toUpperCase() || 'OP';

  const handleShare = (e: React.MouseEvent) => {
    e.stopPropagation();
    navigator.clipboard?.writeText(opportunity.source_url);
    setCopied(true);
    toast.success(t('Link copied', 'បានចម្លងតំណ'), { description: opportunity.title });
    setTimeout(() => setCopied(false), 2000);
  };

  const place =
    opportunity.location_type === 'local'
      ? opportunity.province_city || t('Cambodia', 'កម្ពុជា')
      : opportunity.country;

  return (
    <article className="group relative flex bg-surface border border-line rounded-2xl hover:border-primary-300 transition-colors">
      {/* Main column */}
      <div className="flex-1 min-w-0 p-5 flex flex-col">
        <div className="flex items-start gap-3">
          <div
            className="w-10 h-10 rounded-xl bg-neutral-100 text-neutral-700 font-display font-bold text-sm flex items-center justify-center shrink-0"
            aria-hidden
          >
            {initials}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1 text-sm">
              <span className="font-semibold text-ink truncate">{opportunity.organization}</span>
              {opportunity.is_verified && (
                <span className="shrink-0 text-staff-600" title={t('Verified listing', 'ឱកាសដែលបានផ្ទៀងផ្ទាត់')}>
                  <BadgeCheck className="w-4 h-4" aria-label={t('Verified', 'បានផ្ទៀងផ្ទាត់')} />
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 mt-1">
              <Badge tone={CATEGORY_TONE[opportunity.category] ?? 'neutral'}>{categoryLabel(opportunity.category, language)}</Badge>
              <span className="text-xs text-muted inline-flex items-center gap-1">
                {opportunity.location_type === 'local' ? (
                  <MapPin className="w-3.5 h-3.5 shrink-0" aria-hidden />
                ) : (
                  <Globe className="w-3.5 h-3.5 shrink-0" aria-hidden />
                )}
                <span>{place}</span>
              </span>
              <MatchBadge score={opportunity.match_score} language={language} size="xs" />
            </div>
          </div>
        </div>

        <h3 className="mt-3 text-lg font-semibold leading-snug text-ink line-clamp-2">
          <button
            type="button"
            onClick={() => onSelect(opportunity)}
            className="text-left hover:text-primary-700 hover:underline decoration-primary-300 underline-offset-4"
          >
            {opportunity.title}
          </button>
        </h3>

        <p className="mt-1.5 text-sm text-muted line-clamp-2">{opportunity.description}</p>

        <ul className="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-xs text-neutral-700">
          {opportunity.salary_or_funding && <li className="font-medium text-ink">{opportunity.salary_or_funding}</li>}
          <li>{workFormatLabel(opportunity.work_format, language)}</li>
          {opportunity.visa_sponsorship && <li>{t('Visa included', 'រាប់បញ្ចូលទិដ្ឋាការ')}</li>}
          {opportunity.skills &&
            opportunity.skills
              .split(',')
              .slice(0, 3)
              .map(skill => (
                <li key={skill} className="text-muted">
                  {skill.trim()}
                </li>
              ))}
        </ul>

        {/* Actions */}
        <div className="mt-auto pt-4 flex flex-wrap items-center gap-2">
          {showStudentActions &&
            (isApplied ? (
              <span className="h-8 px-3 rounded-lg bg-success-50 text-success-700 text-xs font-semibold inline-flex items-center gap-1">
                <Check className="w-3.5 h-3.5" aria-hidden />
                {t('Applied', 'បានដាក់ពាក្យ')}
              </span>
            ) : (
              <button
                type="button"
                onClick={e => {
                  e.stopPropagation();
                  onApply?.(opportunity);
                }}
                className="h-8 px-3 rounded-lg bg-primary-600 hover:bg-primary-700 text-white text-xs font-semibold"
              >
                {t('Apply', 'ដាក់ពាក្យ')}
              </button>
            ))}
          {showStudentActions && onTrack && (
            <button
              type="button"
              onClick={e => {
                e.stopPropagation();
                onTrack(opportunity);
              }}
              disabled={isTracked}
              className="h-8 px-3 rounded-lg text-xs font-semibold text-neutral-700 hover:bg-neutral-100 disabled:text-muted disabled:hover:bg-transparent"
              title={t('Track in Pipeline', 'តាមដានក្នុងពាក្យសុំរបស់ខ្ញុំ')}
            >
              {isTracked ? t('Tracked', 'កំពុងតាមដាន') : t('Track', 'តាមដាន')}
            </button>
          )}
          <button
            type="button"
            onClick={() => onSelect(opportunity)}
            className="h-8 px-3 rounded-lg text-xs font-semibold text-neutral-700 border border-line hover:bg-neutral-50"
          >
            {t('Details', 'ព័ត៌មានលម្អិត')}
          </button>

          <div className="ml-auto flex items-center gap-0.5">
            <button
              type="button"
              onClick={handleShare}
              className="p-2 rounded-lg text-muted hover:text-ink hover:bg-neutral-100"
              title={t('Copy Application Link', 'ចម្លងតំណដាក់ពាក្យ')}
              aria-label={t('Copy Application Link', 'ចម្លងតំណដាក់ពាក្យ')}
            >
              {copied ? <Check className="w-4 h-4 text-success-600" /> : <Share2 className="w-4 h-4" />}
            </button>
            {showStudentActions && (
              <button
                type="button"
                onClick={e => {
                  e.stopPropagation();
                  onToggleBookmark(opportunity.id);
                }}
                aria-pressed={!!opportunity.is_bookmarked}
                className={cn(
                  'p-2 rounded-lg hover:bg-neutral-100',
                  opportunity.is_bookmarked ? 'text-primary-600' : 'text-muted hover:text-ink'
                )}
                title={opportunity.is_bookmarked ? t('Remove Bookmark', 'ដកចំណាំចេញ') : t('Save Bookmark', 'រក្សាទុកចំណាំ')}
              >
                <Bookmark className={cn('w-4 h-4', opportunity.is_bookmarked && 'fill-current')} />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Deadline stub: the one bold element on the card. */}
      <DeadlineStub info={deadline} language={language} />
    </article>
  );
};

function DeadlineStub({ info, language }: { info: ReturnType<typeof deadlineInfo>; language: Language }) {
  const km = language === 'km';
  const tone = info.closed
    ? 'bg-neutral-100 text-muted'
    : info.urgent
    ? 'bg-danger-50 text-danger-700'
    : info.closingSoon
    ? 'bg-accent-100 text-ink'
    : info.days === null
    ? 'bg-neutral-50 text-muted'
    : 'bg-accent-50/60 text-ink';

  return (
    <div
      className={cn(
        'relative w-[4.75rem] sm:w-24 shrink-0 rounded-r-2xl border-l-2 border-dashed border-line flex flex-col items-center justify-center text-center px-1.5 py-4',
        tone
      )}
    >
      {/* Ticket notches */}
      <span aria-hidden className="absolute -left-[9px] -top-px w-4 h-2 rounded-b-full bg-paper border border-t-0 border-line" />
      <span aria-hidden className="absolute -left-[9px] -bottom-px w-4 h-2 rounded-t-full bg-paper border border-b-0 border-line" />

      {info.days !== null && info.days > 0 && !info.closed ? (
        <>
          <span className="font-display text-3xl font-bold leading-none tabular-nums">{info.days}</span>
          <span className="mt-1 text-xs font-medium leading-tight">
            {km ? 'ថ្ងៃទៀត' : info.days === 1 ? 'day left' : 'days left'}
          </span>
        </>
      ) : (
        <span className="font-display text-base font-bold leading-tight">{info.label}</span>
      )}
      {info.date && <span className="mt-2 text-xs opacity-80 tabular-nums">{info.date}</span>}
      {info.closingSoon && !info.closed && (
        <span className="mt-1 text-[0.7rem] font-semibold leading-tight">{km ? 'ជិតផុតកំណត់' : 'Closing soon'}</span>
      )}
    </div>
  );
}
