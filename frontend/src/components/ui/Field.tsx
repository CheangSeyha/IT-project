import React from 'react';
import { cn } from '@/lib/utils';

export const inputClasses =
  'w-full h-10 px-3 rounded-lg bg-surface border border-line text-sm text-ink placeholder:text-neutral-400 ' +
  'focus:outline-none focus:border-primary-600 focus:ring-2 focus:ring-primary-600/20 transition-colors ' +
  'disabled:bg-neutral-100 disabled:text-muted';

export const textareaClasses = cn(inputClasses, 'h-auto py-2 leading-relaxed');

/** Label + control + hint or error. Pass the control as children with the same id as htmlFor. */
export function Field({
  label,
  htmlFor,
  hint,
  error,
  required,
  className,
  children,
}: {
  label: React.ReactNode;
  htmlFor: string;
  hint?: React.ReactNode;
  error?: React.ReactNode;
  required?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={cn('space-y-1.5', className)}>
      <label htmlFor={htmlFor} className="block text-sm font-medium text-ink">
        {label}
        {required && <span className="text-danger-600"> *</span>}
      </label>
      {children}
      {error ? (
        <p className="text-xs text-danger-700" role="alert">{error}</p>
      ) : hint ? (
        <p className="text-xs text-muted">{hint}</p>
      ) : null}
    </div>
  );
}
