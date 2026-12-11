'use client';

import React from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import confetti from 'canvas-confetti';
import { toast } from 'sonner';
import { Opportunity, ApplicationStatus, Language } from '@/types';
import { MatchBadge } from '@/components/MatchBadge';
import {
    CheckCircle2,
  Send,
  Clock,
  Award,
  Bookmark,
  Building,
  MapPin,
  Globe,
  Archive,
} from 'lucide-react';

interface ApplicationTrackerViewProps {
  opportunities: Opportunity[];
  trackers: Record<number, ApplicationStatus>;
  onUpdateStatus: (opportunityId: number, status: ApplicationStatus) => void;
  onSelect: (opp: Opportunity) => void;
  language?: Language;
}

export const ApplicationTrackerView: React.FC<ApplicationTrackerViewProps> = ({
  opportunities,
  trackers,
  onUpdateStatus,
  onSelect,
  language = 'en',
}) => {
  const columns: {
    id: ApplicationStatus;
    title: string;
    color: string;
    badgeBg: string;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    {
      id: 'saved',
      title: language === 'km' ? 'បានរក្សាទុក' : 'Saved',
      color: 'border-slate-300 text-slate-700',
      badgeBg: 'bg-slate-100 text-slate-700',
      icon: Bookmark,
    },
    {
      id: 'preparing',
      title: language === 'km' ? 'រៀបចំឯកសារ' : 'Preparing',
      color: 'border-blue-300 text-blue-700',
      badgeBg: 'bg-blue-100 text-blue-800',
      icon: Clock,
    },
    {
      id: 'applied',
      title: language === 'km' ? 'បានដាក់ពាក្យ' : 'Applied',
      color: 'border-purple-300 text-purple-700',
      badgeBg: 'bg-purple-100 text-purple-800',
      icon: Send,
    },
    {
      id: 'interviewing',
      title: language === 'km' ? 'សម្ភាសន៍' : 'Interviewing',
      color: 'border-amber-300 text-amber-700',
      badgeBg: 'bg-amber-100 text-amber-800',
      icon: CheckCircle2,
    },
    {
      id: 'offered',
      title: language === 'km' ? 'ទទួលបានការផ្តល់ជូន' : 'Offers',
      color: 'border-emerald-300 text-emerald-700',
      badgeBg: 'bg-emerald-100 text-emerald-800',
      icon: Award,
    },
    {
      id: 'rejected',
      title: language === 'km' ? 'បណ្ណសារ' : 'Archived',
      color: 'border-rose-300 text-rose-700',
      badgeBg: 'bg-rose-100 text-rose-800',
      icon: Archive,
    },
  ];

  // Tracked applications whose listing is not in the loaded catalogue still need a card.
  const knownIds = new Set(opportunities.map(o => o.id));
  const placeholderFor = (id: number): Opportunity => ({
    id,
    title: language === 'km' ? `ឱកាស #${id}` : `Opportunity #${id}`,
    organization: language === 'km' ? 'មិនមាននៅក្នុងបញ្ជីបច្ចុប្បន្ន' : 'Not in the current listing',
    category: 'job',
    location_type: 'local',
    country: '',
    work_format: 'on_site',
    description: '',
    visa_sponsorship: false,
    source_url: '',
    source_name: '',
    is_verified: false,
    created_at: '',
  });
  const trackedOpportunities: Opportunity[] = [
    ...opportunities,
    ...Object.keys(trackers).map(Number).filter(id => !knownIds.has(id)).map(placeholderFor),
  ];

  const getOpportunitiesByStatus = (status: ApplicationStatus) => {
    return trackedOpportunities.filter(opp => trackers[opp.id] === status);
  };

  const handleStageChange = (opportunity: Opportunity, newStatus: ApplicationStatus) => {
    onUpdateStatus(opportunity.id, newStatus);

    if (newStatus === 'offered') {
      try {
        confetti({
          particleCount: 100,
          spread: 70,
          origin: { y: 0.6 },
          colors: ['#10B981', '#3B82F6', '#F59E0B', '#8B5CF6'],
        });
      } catch {
        // Fallback gracefully if confetti fails
      }
      toast.success(language === 'km' ? 'សូមអបអរសាទរ! អ្នកទទួលបានការផ្តល់ជូនផ្លូវការ' : 'Congratulations! Official Offer Received', {
        description: language === 'km'
          ? `${opportunity.title} នៅ ${opportunity.organization}`
          : `${opportunity.title} at ${opportunity.organization}`,
      });
    } else if (newStatus === 'applied') {
      try {
        confetti({
          particleCount: 50,
          spread: 45,
          origin: { y: 0.7 },
        });
      } catch {
        // Fallback gracefully
      }
      toast.success(language === 'km' ? 'បានសម្គាល់ថាបានដាក់ពាក្យ' : 'Application marked as Submitted', {
        description: language === 'km' ? `សូមសំណាងល្អជាមួយ ${opportunity.organization}!` : `Good luck with ${opportunity.organization}!`,
      });
    } else {
      const col = columns.find(c => c.id === newStatus);
      toast.info(language === 'km' ? `បានផ្លាស់ទៅ ${col ? col.title : newStatus}` : `Moved to ${col ? col.title : newStatus}`, {
        description: opportunity.title,
      });
    }
  };

  const totalTracked = Object.keys(trackers).length;
  const appliedCount = getOpportunitiesByStatus('applied').length;
  const interviewCount = getOpportunitiesByStatus('interviewing').length;
  const offerCount = getOpportunitiesByStatus('offered').length;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      {/* Header & KPI Summary */}
      <div className="flex flex-wrap items-center gap-4">
        {/* Pipeline Summary Mini Badges */}
        <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
          <div className="px-3 py-1.5 bg-white text-slate-800 rounded-2xl border border-slate-200/90 shadow-xs flex items-center space-x-1.5">
            <span className="w-2 h-2 rounded-full bg-slate-400" />
            <span>{totalTracked} {language === 'km' ? 'បានតាមដានសរុប' : 'Total Tracked'}</span>
          </div>
          <div className="px-3 py-1.5 bg-purple-50 text-purple-800 rounded-2xl border border-purple-200/80 shadow-xs flex items-center space-x-1.5">
            <span className="w-2 h-2 rounded-full bg-purple-600" />
            <span>{appliedCount} {language === 'km' ? 'បានដាក់ពាក្យ' : 'Submitted'}</span>
          </div>
          <div className="px-3 py-1.5 bg-amber-50 text-amber-800 rounded-2xl border border-amber-200/80 shadow-xs flex items-center space-x-1.5">
            <span className="w-2 h-2 rounded-full bg-amber-600" />
            <span>{interviewCount} {language === 'km' ? 'កំពុងសម្ភាសន៍' : 'Interviewing'}</span>
          </div>
          <div className="px-3 py-1.5 bg-emerald-50 text-emerald-800 rounded-2xl border border-emerald-200/80 shadow-xs flex items-center space-x-1.5">
            <span className="w-2 h-2 rounded-full bg-emerald-600" />
            <span>{offerCount} {language === 'km' ? 'ការផ្តល់ឱកាស' : 'Offers'}</span>
          </div>
        </div>
      </div>

      {/* Kanban Board Columns */}
      {/* Three wide columns per row; six only on very wide screens, so titles and cards never get squeezed. */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6 gap-5 items-start">
        {columns.map(col => {
          const items = getOpportunitiesByStatus(col.id);
          const ColIcon = col.icon;
          return (
            <div
              key={col.id}
              className="bg-neutral-100/70 rounded-2xl p-3 border border-line flex flex-col min-h-[16rem]"
            >
              {/* Column Header */}
              <div className="flex items-center justify-between gap-3 pb-3 mb-4 border-b border-slate-200/80">
                <span className={`inline-flex items-center gap-2 min-w-0 text-xs font-bold px-3 py-1.5 rounded-xl leading-snug ${col.badgeBg}`}>
                  <ColIcon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{col.title}</span>
                </span>
                <span className="shrink-0 min-w-[1.75rem] text-center text-xs font-bold text-slate-600 bg-white px-2 py-1 rounded-lg border border-slate-200/80 shadow-xs">
                  {items.length}
                </span>
              </div>

              {/* Items */}
              <div className="space-y-3 flex-1">
                {items.length === 0 ? (
                  <div className="min-h-[8rem] flex flex-col items-center justify-center gap-2 border border-dashed border-neutral-300 rounded-xl text-center p-4">
                    {col.id === 'saved' ? (
                      <>
                        <span className="text-sm text-muted">
                          {language === 'km' ? 'រក្សាទុកឱកាសដើម្បីចាប់ផ្តើម' : 'Save listings to start your board'}
                        </span>
                        <Link href="/opportunities" className="text-sm font-semibold text-primary-700 hover:underline underline-offset-4">
                          {language === 'km' ? 'ស្វែងរកឱកាស' : 'Browse opportunities'}
                        </Link>
                      </>
                    ) : (
                      <span className="text-sm text-muted">
                        {language === 'km'
                          ? `ប្តូរដំណាក់កាលនៃកាតណាមួយទៅ “${col.title}”`
                          : `Change a card's stage to “${col.title}” to move it here`}
                      </span>
                    )}
                  </div>
                ) : (
                  items.map(opp => (
                    <motion.div
                      key={opp.id}
                      layout
                      whileHover={{ y: -2, transition: { duration: 0.15 } }}
                      className="bg-white p-3.5 rounded-2xl border border-slate-200/90 shadow-xs hover:shadow-md hover:border-blue-400/80 transition-all flex flex-col justify-between group"
                    >
                      <div>
                        <div className="flex items-center justify-between mb-1.5">
                          <span className="text-[0.7rem] font-extrabold  text-blue-600">
                            {language === 'km'
                              ? opp.category === 'job'
                                ? 'ការងារ'
                                : opp.category === 'internship'
                                ? 'កម្មសិក្សា'
                                : opp.category === 'scholarship'
                                ? 'អាហារូបករណ៍'
                                : opp.category === 'upskilling'
                                ? 'វគ្គបណ្តុះបណ្តាល'
                                : 'កិច្ចការសាលា'
                              : opp.category}
                          </span>
                          <MatchBadge score={opp.match_score} size="xs" language={language} />
                        </div>

                        <h4
                          onClick={() => knownIds.has(opp.id) && onSelect(opp)}
                          className="text-xs font-bold text-slate-900 group-hover:text-blue-600 cursor-pointer line-clamp-2 leading-snug"
                        >
                          {opp.title}
                        </h4>

                        <div className="flex items-center space-x-1 text-[0.75rem] text-slate-500 mt-1">
                          <Building className="w-3 h-3 text-slate-400 shrink-0" />
                          <span className="truncate">{opp.organization}</span>
                        </div>

                        <div className="flex items-center space-x-1 text-[0.7rem] text-slate-400 mt-1">
                          {opp.location_type === 'local' ? (
                            <>
                              <MapPin className="w-3 h-3 text-blue-500 shrink-0" />
                              <span className="truncate">{opp.province_city || (language === 'km' ? 'កម្ពុជា' : 'Cambodia')}</span>
                            </>
                          ) : (
                            <>
                              <Globe className="w-3 h-3 text-indigo-500 shrink-0" />
                              <span className="truncate">{opp.country}</span>
                            </>
                          )}
                        </div>
                      </div>

                      {/* Move Stage Selector */}
                      <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between text-[0.75rem]">
                        <span className="text-slate-400 font-semibold text-[0.7rem]">
                          {language === 'km' ? 'ប្តូរ:' : 'Move:'}
                        </span>
                        <select
                          value={col.id}
                          onChange={(e) => handleStageChange(opp, e.target.value as ApplicationStatus)}
                          className="bg-slate-50 border border-slate-200 rounded-xl px-2 py-0.5 text-[0.75rem] text-slate-700 font-bold focus:outline-none focus:border-blue-500 cursor-pointer hover:bg-white transition-colors"
                        >
                          <option value="saved">{language === 'km' ? 'រក្សាទុក' : 'Saved'}</option>
                          <option value="preparing">{language === 'km' ? 'រៀបចំ' : 'Preparing'}</option>
                          <option value="applied">{language === 'km' ? 'បានដាក់' : 'Applied'}</option>
                          <option value="interviewing">{language === 'km' ? 'សម្ភាសន៍' : 'Interview'}</option>
                          <option value="offered">{language === 'km' ? 'ផ្តល់ឱកាស' : 'Offered'}</option>
                          <option value="rejected">{language === 'km' ? 'ទុកក្នុងបណ្ណសារ' : 'Archived'}</option>
                        </select>
                      </div>
                    </motion.div>
                  ))
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
