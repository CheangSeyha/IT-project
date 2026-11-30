import React from 'react';
import { Sparkles } from 'lucide-react';
import { HIGH_MATCH_THRESHOLD } from '@/services/api';

/** Tier colours: high (60%+) green, partial amber, low grey. */
export function matchTier(score: number): 'high' | 'partial' | 'low' {
  if (score >= HIGH_MATCH_THRESHOLD) return 'high';
  return score >= 35 ? 'partial' : 'low';
}

const TIER_CLASSES = {
  high: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  partial: 'bg-amber-50 text-amber-800 border-amber-200',
  low: 'bg-slate-50 text-slate-500 border-slate-200',
} as const;

interface MatchBadgeProps {
  score: number | null | undefined;
  size?: 'sm' | 'xs';
}

/** Profile match % pill. Renders nothing when there is no score (never a stray "0"). */
export const MatchBadge: React.FC<MatchBadgeProps> = ({ score, size = 'sm' }) => {
  if (score === null || score === undefined) return null;
  const tier = matchTier(score);
  return (
    <span
      className={`${size === 'sm' ? 'text-[11px] px-2' : 'text-[10px] px-1.5'} py-0.5 font-extrabold rounded-full border flex items-center space-x-1 ${TIER_CLASSES[tier]}`}
      title={`${score}% match with your profile`}
    >
      <Sparkles className={size === 'sm' ? 'w-3 h-3' : 'w-2.5 h-2.5'} />
      <span>{score}%</span>
    </span>
  );
};
