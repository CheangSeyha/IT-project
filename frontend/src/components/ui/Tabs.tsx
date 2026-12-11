'use client';

import React from 'react';
import { cn } from '@/lib/utils';

export interface TabItem<T extends string> {
  id: T;
  label: React.ReactNode;
  count?: number;
  icon?: React.ComponentType<{ className?: string }>;
}

/** Underline tabs (role="tablist"). The selected tab is ink with a primary underline. */
export function Tabs<T extends string>({
  items,
  value,
  onChange,
  label,
  className,
}: {
  items: TabItem<T>[];
  value: T;
  onChange: (id: T) => void;
  label: string;
  className?: string;
}) {
  return (
    <div role="tablist" aria-label={label} className={cn('flex gap-1 border-b border-line overflow-x-auto', className)}>
      {items.map(item => {
        const selected = item.id === value;
        const Icon = item.icon;
        return (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={selected}
            onClick={() => onChange(item.id)}
            className={cn(
              '-mb-px inline-flex items-center gap-2 px-3 py-2.5 text-sm font-medium border-b-2 whitespace-nowrap transition-colors',
              selected ? 'border-primary-600 text-ink' : 'border-transparent text-muted hover:text-ink'
            )}
          >
            {Icon && <Icon className="w-4 h-4" />}
            <span>{item.label}</span>
            {item.count !== undefined && (
              <span className={cn('text-xs tabular-nums px-1.5 rounded-md', selected ? 'bg-primary-50 text-primary-700' : 'bg-neutral-100 text-muted')}>
                {item.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
