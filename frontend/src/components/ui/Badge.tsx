import React from 'react';
import { cn } from '@/lib/utils';

export type BadgeTone = 'neutral' | 'primary' | 'accent' | 'teacher' | 'staff' | 'success' | 'danger';

const TONES: Record<BadgeTone, string> = {
  neutral: 'bg-neutral-100 text-neutral-700',
  primary: 'bg-primary-50 text-primary-700',
  accent: 'bg-accent-100 text-accent-900',
  teacher: 'bg-teacher-50 text-teacher-700',
  staff: 'bg-staff-50 text-staff-700',
  success: 'bg-success-50 text-success-700',
  danger: 'bg-danger-50 text-danger-700',
};

/** Small sentence-case label. Square-ish corners: pills are kept for filter chips only. */
export function Badge({
  tone = 'neutral',
  className,
  ...props
}: React.HTMLAttributes<HTMLSpanElement> & { tone?: BadgeTone }) {
  return (
    <span
      className={cn('inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-xs font-medium whitespace-nowrap', TONES[tone], className)}
      {...props}
    />
  );
}
