import React from 'react';
import { Sparkles } from 'lucide-react';
import { HIGH_MATCH_THRESHOLD } from '@/services/api';
import { Language } from '@/types';

/** Tier colours: high (60%+) green, partial amber, low grey. */
export function matchTier(score: number): 'high' | 'partial' | 'low' {
  if (score >= HIGH_MATCH_THRESHOLD) return 'high';
  return score >= 35 ? 'partial' : 'low';
}

const TIER_CLASSES = {
  high: 'bg-success-50 text-success-700 border-success-200',
  partial: 'bg-accent-50 text-accent-900 border-accent-200',
  low: 'bg-neutral-50 text-muted border-line',
} as const;

interface MatchBadgeProps {
  score: number | null | undefined;
  size?: 'sm' | 'xs';
  language?: Language;
}

/** Profile match % pill. Renders nothing when there is no score (never a stray "0"). */
export const MatchBadge: React.FC<MatchBadgeProps> = ({ score, size = 'sm', language = 'en' }) => {
  if (score === null || score === undefined) return null;
  const tier = matchTier(score);
  return (
    <span
      className={`${size === 'sm' ? 'text-[0.75rem] px-2' : 'text-[0.7rem] px-1.5'} py-0.5 font-semibold tabular-nums rounded-md border inline-flex items-center space-x-1 ${TIER_CLASSES[tier]}`}
      title={language === 'km' ? `ត្រូវគ្នា ${score}% ជាមួយប្រវត្តិរូបរបស់អ្នក` : `${score}% match with your profile`}
    >
      <Sparkles className={size === 'sm' ? 'w-3 h-3' : 'w-3 h-3'} />
      <span>{score}%</span>
    </span>
  );
};
