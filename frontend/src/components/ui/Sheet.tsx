'use client';

import React, { useEffect } from 'react';
import { X } from 'lucide-react';
import { cn } from '@/lib/utils';

/** A panel that slides in from the left on small screens (e.g. the catalogue filters). */
export function Sheet({
  open,
  onClose,
  title,
  closeLabel = 'Close',
  footer,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: React.ReactNode;
  closeLabel?: string;
  footer?: React.ReactNode;
  children: React.ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label={typeof title === 'string' ? title : undefined}>
      <div className="absolute inset-0 bg-ink/40" onClick={onClose} />
      <div className={cn('absolute inset-y-0 left-0 w-[min(22rem,90vw)] bg-paper shadow-overlay flex flex-col')}>
        <div className="flex items-center justify-between px-4 h-14 border-b border-line bg-surface">
          <h2 className="text-base font-semibold text-ink">{title}</h2>
          <button type="button" onClick={onClose} aria-label={closeLabel} className="p-2 rounded-lg hover:bg-neutral-100">
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-4">{children}</div>
        {footer && <div className="p-4 border-t border-line bg-surface">{footer}</div>}
      </div>
    </div>
  );
}
