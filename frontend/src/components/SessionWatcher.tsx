'use client';

import { useEffect } from 'react';
import { toast } from 'sonner';
import { fetchCurrentUser, getStoredToken, getStoredUser, getStoredLanguage, logoutUser, saveAuthSession } from '@/services/api';

const EXPIRED_FLAG = 'opphub_session_expired';

function readFlag(): boolean {
  try {
    const set = sessionStorage.getItem(EXPIRED_FLAG) === '1';
    sessionStorage.removeItem(EXPIRED_FLAG);
    return set;
  } catch {
    return false;
  }
}

function setFlag() {
  try {
    sessionStorage.setItem(EXPIRED_FLAG, '1');
  } catch {
    // Storage blocked: the reload still logs the user out, just without the notice.
  }
}

/**
 * Checks the stored login once per page load:
 * - token expired or revoked  -> sign out and reload, then explain why;
 * - role changed by an admin (e.g. a staff request approved) -> pick up the new role.
 * Network errors are ignored so a backend outage never signs anyone out.
 */
export function SessionWatcher({ onReload = () => window.location.reload() }: { onReload?: () => void } = {}) {
  useEffect(() => {
    if (readFlag()) {
      const km = getStoredLanguage() === 'km';
      toast.info(km ? 'វគ្គចូលរបស់អ្នកបានផុតកំណត់' : 'Your session expired', {
        description: km ? 'សូមចូលគណនីម្តងទៀតដើម្បីបន្ត។' : 'Please sign in again to continue.',
      });
    }

    const token = getStoredToken();
    if (!token) return;

    let cancelled = false;
    fetchCurrentUser()
      .then(fresh => {
        if (cancelled) return;
        if (!fresh) {
          logoutUser();
          setFlag();
          onReload();
          return;
        }
        const stored = getStoredUser();
        if (JSON.stringify(stored) !== JSON.stringify(fresh)) {
          saveAuthSession(token, fresh);
          // Pages read the user once on mount, so reload only when access actually changed.
          if (stored?.role !== fresh.role) onReload();
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
    // Runs once per page load by design.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return null;
}
