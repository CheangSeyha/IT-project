'use client';

import React, { useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { ShieldCheck } from 'lucide-react';
import { UserRole } from '@/types';
import { getStoredToken, getStoredUser } from '@/services/api';

interface RoleGuardProps {
  /** Roles allowed on this page. Omit to allow any signed-in user. */
  allow?: UserRole[];
  children: React.ReactNode;
}

const ROLE_LABEL: Record<UserRole, string> = {
  public: 'Public',
  student: 'Student',
  teacher: 'Teacher',
  staff: 'Staff',
  admin: 'Admin',
};

/**
 * Client-side gate for role pages. The API still enforces every permission;
 * this only stops people landing on a dashboard that can't load for them.
 * Children are not mounted until the check passes, so their data fetches never fire.
 */
export const RoleGuard: React.FC<RoleGuardProps> = ({ allow, children }) => {
  const router = useRouter();
  const pathname = usePathname();
  const [allowed, setAllowed] = useState(false);
  const allowKey = allow?.join(',') ?? '';

  useEffect(() => {
    const user = getStoredUser();
    if (!user || !getStoredToken()) {
      router.replace(`/login?next=${encodeURIComponent(pathname || '/')}`);
      return;
    }
    const roles = allowKey ? (allowKey.split(',') as UserRole[]) : null;
    if (roles && !roles.includes(user.role)) {
      toast.error('You don’t have access to that page', {
        description: `It is for ${roles.map(r => ROLE_LABEL[r]).join(' or ')} accounts.`,
      });
      router.replace('/');
      return;
    }
    setAllowed(true);
  }, [allowKey, pathname, router]);

  if (!allowed) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center" aria-busy="true">
        <div className="flex items-center space-x-2 text-xs font-bold text-slate-500">
          <ShieldCheck className="w-4 h-4 text-blue-600 animate-pulse" />
          <span>Checking access…</span>
        </div>
      </div>
    );
  }
  return <>{children}</>;
};
