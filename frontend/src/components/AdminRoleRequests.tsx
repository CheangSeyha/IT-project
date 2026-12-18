'use client';

import React, { useState } from 'react';
import { CheckCircle2, Clock, MailWarning, UserCheck, X, Check, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import type { User } from '@/types';
import { decideRoleRequest, RoleRequestDecision } from '@/services/api';

interface AdminRoleRequestsProps {
  /** Users with a pending teacher/staff request; null while loading. */
  requests: User[] | null;
  error?: string | null;
  onRetry?: () => void;
  /** Called after the server saved the decision, so the page can drop the row and update counts. */
  onDecided: (userId: number, decision: RoleRequestDecision) => void;
}

const ROLE_NAME: Record<string, string> = { teacher: 'Teacher', staff: 'Career staff' };

function waitingFor(createdAt?: string): string {
  if (!createdAt) return '';
  const days = Math.floor((Date.now() - new Date(createdAt).getTime()) / 86_400_000);
  if (days <= 0) return 'Asked today';
  return days === 1 ? 'Waiting 1 day' : `Waiting ${days} days`;
}

/**
 * Account requests: people who signed up as teacher or career staff. They use the site as a student
 * until an admin approves; Decline keeps them a student. The server emails them either way.
 */
export function AdminRoleRequests({ requests, error, onRetry, onDecided }: AdminRoleRequestsProps) {
  const [busyId, setBusyId] = useState<number | null>(null);
  const [confirmingId, setConfirmingId] = useState<number | null>(null);

  const decide = async (u: User, decision: RoleRequestDecision) => {
    setBusyId(u.id);
    try {
      await decideRoleRequest(u.id, decision);
      const role = ROLE_NAME[u.requested_role ?? ''] ?? u.requested_role;
      toast.success(
        decision === 'approve' ? `${u.full_name} is now ${role === 'Teacher' ? 'a teacher' : 'career staff'}` : `Declined ${u.full_name}'s request`,
        { description: 'They were emailed the decision.' }
      );
      onDecided(u.id, decision);
    } catch (err) {
      toast.error(err instanceof Error && err.message ? err.message : 'Failed to save the decision');
    } finally {
      setBusyId(null);
      setConfirmingId(null);
    }
  };

  if (requests === null) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs p-8 text-center text-xs text-slate-500">
        {error ? (
          <div className="space-y-3">
            <p className="text-rose-600 font-semibold">{error}</p>
            {onRetry && (
              <button
                type="button"
                onClick={onRetry}
                className="px-3 py-1.5 rounded-xl bg-slate-900 text-white font-bold inline-flex items-center space-x-1.5"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Try again</span>
              </button>
            )}
          </div>
        ) : (
          <p>Loading requests…</p>
        )}
      </div>
    );
  }

  if (requests.length === 0) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs p-10 text-center space-y-2">
        <div className="w-11 h-11 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto">
          <CheckCircle2 className="w-5 h-5" />
        </div>
        <p className="text-sm font-bold text-slate-900">No requests waiting</p>
        <p className="text-xs text-slate-500">
          When someone signs up as a teacher or career staff, their request shows here.
        </p>
      </div>
    );
  }

  return (
    <ul className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden divide-y divide-slate-100 text-xs">
      {requests.map((u) => {
        const role = ROLE_NAME[u.requested_role ?? ''] ?? u.requested_role ?? '';
        const verified = u.email_verified !== false;
        const busy = busyId === u.id;
        const confirming = confirmingId === u.id;
        return (
          <li
            key={u.id}
            aria-label={u.full_name}
            className="p-4 flex flex-col md:flex-row md:items-center md:justify-between gap-3"
          >
            <div className="flex items-start space-x-3 min-w-0">
              <div className="w-9 h-9 rounded-full bg-purple-600 text-white flex items-center justify-center font-bold shrink-0">
                {u.full_name.charAt(0).toUpperCase()}
              </div>
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-bold text-slate-900 text-sm">{u.full_name}</span>
                  <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-purple-50 text-purple-700 border border-purple-200/80">
                    {role}
                  </span>
                </div>
                <p className="text-slate-500 truncate">{u.email}</p>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px]">
                  {verified ? (
                    <span className="inline-flex items-center space-x-1 text-emerald-700 font-semibold">
                      <UserCheck className="w-3 h-3" />
                      <span>Email verified</span>
                    </span>
                  ) : (
                    <span
                      className="inline-flex items-center space-x-1 text-amber-700 font-semibold"
                      title="You can approve after they confirm the code we emailed them"
                    >
                      <MailWarning className="w-3 h-3" />
                      <span>Email not verified</span>
                    </span>
                  )}
                  {u.field_of_study && <span className="text-slate-500">{u.field_of_study}</span>}
                  {u.created_at && (
                    <span className="inline-flex items-center space-x-1 text-slate-400">
                      <Clock className="w-3 h-3" />
                      <span>{waitingFor(u.created_at)}</span>
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {confirming ? (
                <>
                  <span className="text-slate-600 font-semibold">Keep them a student?</span>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => decide(u, 'decline')}
                    className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold disabled:opacity-50"
                  >
                    Yes, decline
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setConfirmingId(null)}
                    className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold"
                  >
                    Cancel
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    disabled={busy || !verified}
                    onClick={() => decide(u, 'approve')}
                    title={verified ? `Make ${u.full_name} ${role.toLowerCase()}` : 'Approve after they verify their email'}
                    className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold inline-flex items-center space-x-1 disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>Approve</span>
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setConfirmingId(u.id)}
                    className="px-3 py-1.5 rounded-xl bg-white hover:bg-rose-50 text-rose-600 border border-rose-200 font-bold inline-flex items-center space-x-1 disabled:opacity-50"
                  >
                    <X className="w-3.5 h-3.5" />
                    <span>Decline</span>
                  </button>
                </>
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
