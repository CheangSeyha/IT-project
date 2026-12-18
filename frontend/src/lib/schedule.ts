// Scheduled or manual retrieval per crawler source (docs/testing/scheduled-retrieval-test-plan.md).
// The values are the backend's schedule_interval texts (app/services/crawler/scheduler.parse_interval).

export type ScheduleMode = 'scheduled' | 'manual';

export const SCHEDULE_INTERVALS: { value: string; en: string; km: string }[] = [
  { value: 'Hourly', en: 'Every hour', km: 'រៀងរាល់ម៉ោង' },
  { value: 'Every 3 hours', en: 'Every 3 hours', km: 'រៀងរាល់ ៣ ម៉ោង' },
  { value: 'Every 6 hours', en: 'Every 6 hours', km: 'រៀងរាល់ ៦ ម៉ោង' },
  { value: 'Every 12 hours', en: 'Every 12 hours', km: 'រៀងរាល់ ១២ ម៉ោង' },
  { value: 'Daily', en: 'Daily', km: 'ប្រចាំថ្ងៃ' },
  { value: 'Weekly', en: 'Weekly', km: 'ប្រចាំសប្តាហ៍' },
];

export const DEFAULT_INTERVAL = 'Every 6 hours';

/** The backend sends UTC times without a zone ("2026-12-19T08:00:00"); read them as UTC. */
export function parseServerDate(value: string): Date {
  return new Date(/[zZ]|[+-]\d\d:?\d\d$/.test(value) ? value : `${value}Z`);
}

/** "in 5 min", "in 3 h", "in 2 days", or "soon" when it is due now (the next check runs it). */
export function nextRunText(nextRunAt: string | null | undefined, now: Date = new Date()): { en: string; km: string } | null {
  if (!nextRunAt) return null;
  const minutes = Math.round((parseServerDate(nextRunAt).getTime() - now.getTime()) / 60_000);
  if (minutes <= 1) return { en: 'soon', km: 'ឆាប់ៗ' };
  if (minutes < 60) return { en: `in ${minutes} min`, km: `ក្នុង ${minutes} នាទី` };
  const hours = Math.round(minutes / 60);
  if (hours < 48) return { en: `in ${hours} h`, km: `ក្នុង ${hours} ម៉ោង` };
  const days = Math.round(hours / 24);
  return { en: `in ${days} days`, km: `ក្នុង ${days} ថ្ងៃ` };
}
