'use client';

import React, { useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { ShieldCheck } from 'lucide-react';
import { UserRole } from '@/types';
import { getStoredToken, getStoredUser, getStoredLanguage } from '@/services/api';
import { useLanguage, roleLabel } from '@/lib/i18n';

interface RoleGuardProps {
  /** Roles allowed on this page. Omit to allow any signed-in user. */
  allow?: UserRole[];
  children: React.ReactNode;
}

/**
 * Client-side gate for role pages. The API still enforces every permission;
 * this only stops people landing on a dashboard that can't load for them.
 * Children are not mounted until the check passes, so their data fetches never fire.
 */
export const RoleGuard: React.FC<RoleGuardProps> = ({ allow, children }) => {
  const router = useRouter();
  const pathname = usePathname();
  const [allowed, setAllowed] = useState(false);
  const { t } = useLanguage();
  const allowKey = allow?.join(',') ?? '';

  useEffect(() => {
    const user = getStoredUser();
    if (!user || !getStoredToken()) {
      router.replace(`/login?next=${encodeURIComponent(pathname || '/')}`);
      return;
    }
    const roles = allowKey ? (allowKey.split(',') as UserRole[]) : null;
    if (roles && !roles.includes(user.role)) {
      // Read the stored choice directly: this runs on mount, possibly before the provider has loaded it.
      const lang = getStoredLanguage();
      if (user.requested_role && roles.includes(user.requested_role)) {
        // Asked for this role, but an admin has not approved it yet: say so instead of "no access".
        toast.info(
          lang === 'km'
            ? `សំណើគណនី${roleLabel(user.requested_role, 'km')}របស់អ្នក កំពុងរង់ចាំការអនុម័តពីអ្នកគ្រប់គ្រង`
            : `Your ${roleLabel(user.requested_role, 'en').toLowerCase()} request is waiting for admin approval`,
          {
            description:
              lang === 'km'
                ? 'អ្នកអាចប្រើមុខងារសិស្សបានរហូតដល់វាត្រូវបានអនុម័ត។'
                : 'You can use the student features until it is approved.',
          }
        );
        router.replace('/opportunities');
        return;
      }
      toast.error(lang === 'km' ? 'អ្នកមិនមានសិទ្ធិចូលទំព័រនោះទេ' : 'You don’t have access to that page', {
        description:
          lang === 'km'
            ? `ទំព័រនេះសម្រាប់គណនី${roles.map(r => roleLabel(r, 'km')).join(' ឬ ')}។`
            : `It is for ${roles.map(r => roleLabel(r, 'en')).join(' or ')} accounts.`,
      });
      router.replace('/');
      return;
    }
    setAllowed(true);
  }, [allowKey, pathname, router]);

  if (!allowed) {
    return (
      <div className="min-h-screen bg-paper flex items-center justify-center" aria-busy="true">
        <div className="flex items-center gap-2 text-sm font-medium text-muted">
          <ShieldCheck className="w-4 h-4 text-primary-600 animate-pulse" />
          <span>{t('Checking access…', 'កំពុងពិនិត្យសិទ្ធិ…')}</span>
        </div>
      </div>
    );
  }
  return <>{children}</>;
};
