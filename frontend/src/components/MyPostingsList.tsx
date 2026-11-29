'use client';

import React from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  Building,
  Calendar,
  ExternalLink,
  Inbox,
  MapPin,
  Pencil,
  Plus,
  RotateCw,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { Opportunity } from '@/types';
import { timeAgo } from '@/lib/utils';

export type LoadState = 'loading' | 'error' | 'ready';

interface MyPostingsListProps {
  postings: Opportunity[];
  state: LoadState;
  errorMessage?: string;
  onRetry: () => void;
  onCreate: () => void;
  onEdit: (opp: Opportunity) => void;
  onDelete: (opp: Opportunity) => void;
  title?: string;
  subtitle?: string;
}

/** "Only listings I posted, with Edit/Delete" (mock-up N1) plus empty/loading/error states (N5). */
export const MyPostingsList: React.FC<MyPostingsListProps> = ({
  postings,
  state,
  errorMessage,
  onRetry,
  onCreate,
  onEdit,
  onDelete,
  title = 'My Postings',
  subtitle = 'Listings you posted. Only you and admins can edit or delete them.',
}) => {
  return (
    <div className="bg-white rounded-3xl border border-slate-200/90 shadow-2xs overflow-hidden">
      <div className="p-5 border-b border-slate-100 flex items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-slate-900">{title}</h3>
          <p className="text-[11px] text-slate-500">{subtitle}</p>
        </div>
        {state === 'ready' && (
          <span className="text-xs font-bold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-full border border-emerald-200 shrink-0">
            {postings.length} Posted
          </span>
        )}
      </div>

      {state === 'loading' ? (
        <div className="p-5 space-y-3" aria-busy="true" aria-label="Loading your postings">
          {[0, 1, 2].map(i => (
            <div key={i} className="p-4 rounded-2xl border border-slate-100 bg-slate-50/60 space-y-2.5 animate-pulse">
              <div className="flex space-x-2">
                <div className="h-4 w-14 rounded-full bg-slate-200" />
                <div className="h-4 w-24 rounded-full bg-slate-200" />
              </div>
              <div className="h-4 w-2/3 rounded-full bg-slate-200" />
              <div className="h-3 w-1/3 rounded-full bg-slate-200" />
            </div>
          ))}
        </div>
      ) : state === 'error' ? (
        <div className="py-14 px-6 text-center space-y-3">
          <div className="w-12 h-12 rounded-full bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center mx-auto">
            <AlertTriangle className="w-5 h-5" />
          </div>
          <p className="text-sm font-bold text-slate-900">
            {errorMessage || "Couldn't load. Check your connection."}
          </p>
          <button
            onClick={onRetry}
            className="inline-flex items-center space-x-1.5 px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-800 text-xs font-bold transition-colors"
          >
            <RotateCw className="w-3.5 h-3.5" />
            <span>Try again</span>
          </button>
        </div>
      ) : postings.length === 0 ? (
        <div className="py-14 px-6 text-center space-y-3">
          <div className="w-12 h-12 rounded-full bg-blue-50 border border-blue-100 text-blue-600 flex items-center justify-center mx-auto">
            <Inbox className="w-5 h-5" />
          </div>
          <p className="text-sm font-bold text-slate-900">You haven&apos;t posted anything yet</p>
          <button
            onClick={onCreate}
            className="inline-flex items-center space-x-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-sm transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Post your first opportunity</span>
          </button>
        </div>
      ) : (
        <ul className="divide-y divide-slate-100 text-xs">
          {postings.map(opp => {
            const closed = !!opp.deadline && new Date(opp.deadline) < new Date();
            return (
              <li
                key={opp.id}
                className="p-4 hover:bg-slate-50/80 transition-colors flex flex-col md:flex-row md:items-center justify-between gap-3"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-md bg-blue-50 text-blue-700">
                      {opp.category.replace('_', ' ')}
                    </span>
                    {opp.is_verified && (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 flex items-center space-x-1">
                        <ShieldCheck className="w-3 h-3" />
                        <span>Verified Partner</span>
                      </span>
                    )}
                    <span className="text-[11px] text-slate-400">
                      {opp.location_type === 'local' ? 'Cambodia' : 'International'}
                    </span>
                  </div>
                  <h4 className="font-extrabold text-slate-900 text-sm break-words">{opp.title}</h4>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500">
                    <span className="flex items-center space-x-1">
                      <Building className="w-3 h-3 text-slate-400" />
                      <span>{opp.organization}</span>
                    </span>
                    <span className="flex items-center space-x-1">
                      <MapPin className="w-3 h-3 text-slate-400" />
                      <span>{opp.province_city || opp.country}</span>
                    </span>
                    {opp.deadline && (
                      <span className={`flex items-center space-x-1 font-semibold ${closed ? 'text-rose-600' : 'text-amber-700'}`}>
                        <Calendar className="w-3 h-3" />
                        <span>
                          {closed ? 'Closed' : 'Deadline'}: {new Date(opp.deadline).toLocaleDateString()}
                        </span>
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-400">Posted by you · {timeAgo(opp.created_at)}</p>
                </div>

                <div className="flex items-center space-x-2 self-end md:self-auto shrink-0">
                  <Link
                    href={`/opportunities/${opp.id}`}
                    className="px-3 py-1.5 rounded-xl border border-slate-200 hover:bg-white text-slate-700 font-semibold flex items-center space-x-1 transition-colors"
                  >
                    <ExternalLink className="w-3 h-3" />
                    <span>View</span>
                  </Link>
                  <button
                    onClick={() => onEdit(opp)}
                    className="px-3 py-1.5 rounded-xl border border-blue-200 bg-blue-50 hover:bg-blue-100 text-blue-700 font-semibold flex items-center space-x-1 transition-colors"
                  >
                    <Pencil className="w-3 h-3" />
                    <span>Edit</span>
                  </button>
                  <button
                    onClick={() => onDelete(opp)}
                    className="px-3 py-1.5 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 font-semibold flex items-center space-x-1 transition-colors"
                  >
                    <Trash2 className="w-3 h-3" />
                    <span>Delete</span>
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
};
