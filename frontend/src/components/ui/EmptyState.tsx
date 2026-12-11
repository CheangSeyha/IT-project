import React from 'react';
import { cn } from '@/lib/utils';

/** An empty screen is an invitation to act: always give the next step. */
export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  className,
}: {
  icon?: React.ComponentType<{ className?: string }>;
  title: React.ReactNode;
  description?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('flex flex-col items-center text-center gap-2 px-6 py-12 border border-dashed border-neutral-300 rounded-2xl bg-surface', className)}>
      {Icon && (
        <div className="w-11 h-11 rounded-xl bg-neutral-100 text-muted flex items-center justify-center mb-1">
          <Icon className="w-5 h-5" />
        </div>
      )}
      <h3 className="text-base font-semibold text-ink">{title}</h3>
      {description && <p className="text-sm text-muted max-w-sm">{description}</p>}
      {action && <div className="mt-3">{action}</div>}
    </div>
  );
}
