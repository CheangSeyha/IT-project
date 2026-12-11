import type { Language } from '@/types';
import { dateLocale } from '@/lib/i18n';

export interface DeadlineInfo {
  /** Main text: "5 days left", "Today", "Closed", "Rolling". */
  label: string;
  /** Short date, e.g. "Dec 18" (empty when there is no deadline). */
  date: string;
  /** Fewer than 7 days left: shown in the danger color. */
  urgent: boolean;
  /** 14 days or fewer left (the "closing soon" filter uses the same window). */
  closingSoon: boolean;
  closed: boolean;
  /** Whole days left (0 = today); null when there is no deadline. */
  days: number | null;
}

const DAY = 86400000;

/** What the deadline stub on a card says. */
export function deadlineInfo(deadline: string | undefined | null, language: Language = 'en', now: Date = new Date()): DeadlineInfo {
  const km = language === 'km';
  if (!deadline) {
    return { label: km ? 'គ្មានថ្ងៃកំណត់' : 'Rolling', date: '', urgent: false, closingSoon: false, closed: false, days: null };
  }
  const end = new Date(deadline);
  const date = end.toLocaleDateString(dateLocale(language), { month: 'short', day: 'numeric' });
  // Whole days between the two calendar dates (local time), so "tomorrow" is 1 whatever the hour.
  const startOf = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const days = Math.round((startOf(end) - startOf(now)) / DAY);
  if (days < 0) {
    return { label: km ? 'បានបិទ' : 'Closed', date, urgent: false, closingSoon: false, closed: true, days };
  }
  if (days === 0) {
    return { label: km ? 'ថ្ងៃនេះ' : 'Today', date, urgent: true, closingSoon: true, closed: false, days };
  }
  const label = km ? `នៅសល់ ${days} ថ្ងៃ` : `${days} ${days === 1 ? 'day' : 'days'} left`;
  return { label, date, urgent: days < 7, closingSoon: days <= 14, closed: false, days };
}
