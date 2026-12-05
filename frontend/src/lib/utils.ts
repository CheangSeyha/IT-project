import { ClassValue, clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

const KM_UNITS: Record<string, string> = { year: 'ឆ្នាំ', month: 'ខែ', day: 'ថ្ងៃ', hour: 'ម៉ោង', minute: 'នាទី' };

/** "just now", "5 minutes ago", "3 days ago" … for a past ISO date (Khmer with language 'km'). */
export function timeAgo(iso: string | undefined, now: Date = new Date(), language: 'en' | 'km' = 'en'): string {
  if (!iso) return '';
  // The API sends naive UTC timestamps (no "Z"); treat them as UTC.
  const date = new Date(/[zZ]|[+-]\d\d:?\d\d$/.test(iso) ? iso : `${iso}Z`);
  const seconds = Math.max(0, Math.round((now.getTime() - date.getTime()) / 1000));
  const units: [number, string][] = [
    [60 * 60 * 24 * 365, 'year'],
    [60 * 60 * 24 * 30, 'month'],
    [60 * 60 * 24, 'day'],
    [60 * 60, 'hour'],
    [60, 'minute'],
  ];
  for (const [size, name] of units) {
    const n = Math.floor(seconds / size);
    if (n >= 1) return language === 'km' ? `${n} ${KM_UNITS[name]}មុន` : `${n} ${name}${n === 1 ? '' : 's'} ago`;
  }
  return language === 'km' ? 'អម្បាញ់មិញ' : 'just now';
}

/** `YYYY-MM-DD` for an <input type="date">, from an ISO date (or today when omitted). */
export function toDateInputValue(iso?: string): string {
  if (iso) return iso.slice(0, 10);
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
