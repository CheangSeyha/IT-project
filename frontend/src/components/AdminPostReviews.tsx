'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { CalendarClock, Check, CheckCircle2, ExternalLink, MapPin, RefreshCw, X } from 'lucide-react';
import { toast } from 'sonner';
import type { ReviewQueueItem } from '@/types';
import { reviewPosting, PostReviewDecision } from '@/services/api';
import { safeExternalUrl } from '@/lib/utils';

interface AdminPostReviewsProps {
  /** Posts waiting for review; null while loading. */
  posts: ReviewQueueItem[] | null;
  error?: string | null;
  onRetry?: () => void;
  /** Called after the server saved the decision, so the page can drop the row. */
  onReviewed: (id: number, decision: PostReviewDecision) => void;
}

const ROLE_NAME: Record<string, string> = { teacher: 'Teacher', staff: 'Career staff', admin: 'Admin' };

function shortDate(value?: string | null): string {
  if (!value) return '';
  return new Date(value).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}

/**
 * Posts from teachers and career staff that students can't see yet. Approve publishes the post;
 * Reject needs a reason, which the poster sees in My postings and in the email.
 */
export function AdminPostReviews({ posts, error, onRetry, onReviewed }: AdminPostReviewsProps) {
  const [busyId, setBusyId] = useState<number | null>(null);
  const [rejectingId, setRejectingId] = useState<number | null>(null);
  const [reason, setReason] = useState('');
  const [openId, setOpenId] = useState<number | null>(null);

  const decide = async (post: ReviewQueueItem, decision: PostReviewDecision) => {
    setBusyId(post.id);
    try {
      await reviewPosting(post.id, decision, decision === 'reject' ? reason.trim() : undefined);
      toast.success(decision === 'approve' ? `Published "${post.title}"` : `Sent "${post.title}" back to the poster`, {
        description: 'The poster was emailed the decision.',
      });
      setRejectingId(null);
      setReason('');
      onReviewed(post.id, decision);
    } catch (err) {
      toast.error(err instanceof Error && err.message ? err.message : 'Failed to save the review');
    } finally {
      setBusyId(null);
    }
  };

  if (posts === null) {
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
          <p>Loading posts…</p>
        )}
      </div>
    );
  }

  if (posts.length === 0) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs p-10 text-center space-y-2">
        <div className="w-11 h-11 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto">
          <CheckCircle2 className="w-5 h-5" />
        </div>
        <p className="text-sm font-bold text-slate-900">No posts waiting for review</p>
        <p className="text-xs text-slate-500">
          When a teacher or career staff member posts or edits a listing, it shows here before students can see it.
        </p>
      </div>
    );
  }

  return (
    <ul className="space-y-3 text-xs">
      {posts.map((post) => {
        const busy = busyId === post.id;
        const rejecting = rejectingId === post.id;
        const open = openId === post.id;
        const role = ROLE_NAME[post.poster_role ?? ''] ?? post.poster_role ?? '';
        const reasonId = `reject-reason-${post.id}`;
        return (
          <li
            key={post.id}
            aria-label={post.title}
            className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs p-4 sm:p-5 space-y-3"
          >
            <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-3">
              <div className="min-w-0 space-y-1.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 uppercase">
                    {post.category.replace('_', ' ')}
                  </span>
                  {role && (
                    <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-purple-50 text-purple-700 border border-purple-200/80">
                      {role}
                    </span>
                  )}
                  {post.reviewed_at && (
                    <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-amber-50 text-amber-700">
                      Edited after a review
                    </span>
                  )}
                </div>
                <h4 className="font-bold text-slate-900 text-sm break-words">{post.title}</h4>
                <p className="text-slate-500">
                  {post.organization} · <MapPin className="inline w-3 h-3 -mt-0.5" aria-hidden />{' '}
                  {post.province_city || post.country}
                  {post.deadline && (
                    <>
                      {' '}· <CalendarClock className="inline w-3 h-3 -mt-0.5" aria-hidden /> Deadline {shortDate(post.deadline)}
                    </>
                  )}
                </p>
                <p className="text-[11px] text-slate-400">
                  Posted by {post.poster_name || 'a deleted account'}
                  {post.poster_email ? ` (${post.poster_email})` : ''} · {shortDate(post.updated_at || post.created_at)}
                </p>
              </div>

              {!rejecting && (
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setOpenId(open ? null : post.id)}
                    aria-expanded={open}
                    className="px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold"
                  >
                    {open ? 'Hide details' : 'Details'}
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => decide(post, 'approve')}
                    className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold inline-flex items-center space-x-1 disabled:opacity-50"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>Approve</span>
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      setRejectingId(post.id);
                      setReason('');
                    }}
                    className="px-3 py-1.5 rounded-xl bg-white hover:bg-rose-50 text-rose-600 border border-rose-200 font-bold inline-flex items-center space-x-1 disabled:opacity-50"
                  >
                    <X className="w-3.5 h-3.5" />
                    <span>Reject</span>
                  </button>
                </div>
              )}
            </div>

            {open && (
              <div className="rounded-xl bg-slate-50 border border-slate-100 p-3 space-y-2 text-slate-700">
                <p className="whitespace-pre-line">{post.description}</p>
                {post.requirements && (
                  <p className="whitespace-pre-line">
                    <span className="font-bold">Requirements: </span>
                    {post.requirements}
                  </p>
                )}
                {post.skills && (
                  <p>
                    <span className="font-bold">Skills: </span>
                    {post.skills}
                  </p>
                )}
                <div className="flex flex-wrap gap-3">
                  {(() => {
                    const externalHref = safeExternalUrl(post.source_url);
                    if (!externalHref) return null;
                    return (
                      <a
                        href={externalHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-blue-600 hover:underline inline-flex items-center space-x-1"
                      >
                        <span>Source link</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    );
                  })()}
                  <Link href={`/opportunities/${post.id}`} className="text-blue-600 hover:underline">
                    Preview as a listing
                  </Link>
                </div>
              </div>
            )}

            {rejecting && (
              <div className="rounded-xl bg-rose-50/60 border border-rose-200 p-3 space-y-2">
                <label htmlFor={reasonId} className="block font-bold text-slate-800">
                  Reason for the poster
                </label>
                <textarea
                  id={reasonId}
                  value={reason}
                  maxLength={500}
                  rows={2}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="e.g. The deadline has passed, or add the organization's real website."
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800 focus:outline-none focus:border-rose-400"
                />
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={busy || !reason.trim()}
                    onClick={() => decide(post, 'reject')}
                    className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    Send rejection
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setRejectingId(null)}
                    className="px-3 py-1.5 rounded-xl bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 font-semibold"
                  >
                    Cancel
                  </button>
                  <span className="text-[11px] text-slate-500">They can edit the post and send it again.</span>
                </div>
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
