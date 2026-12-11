'use client';

import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { Hourglass, X } from 'lucide-react';
import { getStoredUser } from '@/services/api';
import { roleLabel, useLanguage } from '@/lib/i18n';
import type { UserRole } from '@/types';

const HIDDEN_ON = ['/verify-email', '/login', '/signin'];
const DISMISS_KEY = 'opphub_pending_banner_dismissed';

/**
 * Someone who signed up as teacher or staff is a student until an admin approves the request.
 * Tell them so on every page (dismissible for this browser session), instead of letting
 * the teacher/staff pages simply refuse them.
 */
export function PendingRoleBanner() {
  const pathname = usePathname();
  const { t, language } = useLanguage();
  const [requested, setRequested] = useState<UserRole | null>(null);

  useEffect(() => {
    const user = getStoredUser();
    const dismissed = typeof window !== 'undefined' && sessionStorage.getItem(DISMISS_KEY) === '1';
    setRequested(
      user?.requested_role && !dismissed && !HIDDEN_ON.includes(pathname ?? '') ? user.requested_role : null
    );
  }, [pathname]);

  if (!requested) return null;
  const role = roleLabel(requested, language).toLowerCase();
  return (
    <div role="status" className="bg-teacher-50 border-b border-teacher-200 text-teacher-900 text-sm">
      <div className="max-w-7xl mx-auto px-4 py-2 flex items-center justify-center gap-2 text-center">
        <Hourglass className="w-4 h-4 shrink-0" aria-hidden />
        <span>
          {t(
            `Your ${role} request is waiting for admin approval. Until then you can use OpportunityHub as a student.`,
            `សំណើសិទ្ធិ${roleLabel(requested, 'km')}របស់អ្នកកំពុងរង់ចាំការអនុម័តពីអ្នកគ្រប់គ្រង។ ក្នុងពេលនេះ អ្នកអាចប្រើជាសិស្សបាន។`
          )}
        </span>
        <button
          type="button"
          onClick={() => {
            sessionStorage.setItem(DISMISS_KEY, '1');
            setRequested(null);
          }}
          className="p-1 rounded-md hover:bg-teacher-100"
          aria-label={t('Dismiss', 'បិទ')}
        >
          <X className="w-4 h-4" aria-hidden />
        </button>
      </div>
    </div>
  );
}
