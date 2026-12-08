'use client';

import React from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import { Language, OpportunityCategory } from '@/types';
import {
  Briefcase,
  Award,
  GraduationCap,
  Sparkles,
  BookOpen,
  Compass,
  CheckCircle2,
  ArrowRight,
  LayoutDashboard,
} from 'lucide-react';

interface OpportunityTracksSectionProps {
  language?: Language;
  categoryCounts?: Record<string, number>;
  onSelectCategory?: (category: OpportunityCategory) => void;
}

interface TrackItem {
  id: OpportunityCategory;
  icon: React.ComponentType<{ className?: string }>;
  accentBg: string;
  accentText: string;
  badgeCls: string;
  borderHover: string;
  titleEn: string;
  titleKm: string;
  subtitleEn: string;
  subtitleKm: string;
  bulletsEn: string[];
  bulletsKm: string[];
  ctaEn: string;
  ctaKm: string;
}

const TRACKS: TrackItem[] = [
  {
    id: 'job',
    icon: Briefcase,
    accentBg: 'bg-blue-50',
    accentText: 'text-blue-600',
    badgeCls: 'bg-blue-100/80 text-blue-800 border-blue-200/80',
    borderHover: 'hover:border-blue-300',
    titleEn: 'Jobs & Career Roles',
    titleKm: 'ការងារ និងអាជីពបច្ចេកវិទ្យា',
    subtitleEn: 'Full-time, hybrid, and remote tech & corporate roles across Cambodia and abroad.',
    subtitleKm: 'មុខតំណែងពេញម៉ោង ចម្រុះ និងពីចម្ងាយនៅក្រុមហ៊ុនក្នុងស្រុក និងអន្តរជាតិ។',
    bulletsEn: [
      'Clear salary bands & compensation ranges',
      'NSSF, health & transport allowance tags',
      'Direct verified employer application links',
    ],
    bulletsKm: [
      'បង្ហាញប្រាក់បៀវត្ស និងអត្ថប្រយោជន៍ច្បាស់លាស់',
      'តម្រង ប.ស.ស ធានារ៉ាប់រង និងប្រាក់ឧបត្ថម្ភធ្វើដំណើរ',
      'តំណដាក់ពាក្យផ្ទាល់ទៅកាន់និយោជកផ្លូវការ',
    ],
    ctaEn: 'Filter Jobs',
    ctaKm: 'ស្វែងរកការងារ',
  },
  {
    id: 'scholarship',
    icon: Award,
    accentBg: 'bg-amber-50',
    accentText: 'text-amber-600',
    badgeCls: 'bg-amber-100/80 text-amber-800 border-amber-200/80',
    borderHover: 'hover:border-amber-300',
    titleEn: 'Global & Ministry Scholarships',
    titleKm: 'អាហារូបករណ៍ជាតិ និងអន្តរជាតិ',
    subtitleEn: 'Fully and partially funded fellowships from Chevening, MEXT, Australia Awards & MoEYS.',
    subtitleKm: 'អាហារូបករណ៍ពេញលេញពី Chevening, MEXT, Australia Awards និងក្រសួងអប់រំ។',
    bulletsEn: [
      'Full tuition, stipend & airfare coverage details',
      'IELTS, TOEFL & degree eligibility filters',
      'Official embassy & ministry deadline alerts',
    ],
    bulletsKm: [
      'ព័ត៌មានថ្លៃសិក្សា ប្រាក់ឧបត្ថម្ភ និងសំបុត្រយន្តហោះ',
      'តម្រងលក្ខខណ្ឌ IELTS, TOEFL និងកម្រិតសញ្ញាបត្រ',
      'ការដាស់តឿនថ្ងៃផុតកំណត់ផ្លូវការពីស្ថានទូត',
    ],
    ctaEn: 'Filter Scholarships',
    ctaKm: 'ស្វែងរកអាហារូបករណ៍',
  },
  {
    id: 'internship',
    icon: GraduationCap,
    accentBg: 'bg-purple-50',
    accentText: 'text-purple-600',
    badgeCls: 'bg-purple-100/80 text-purple-800 border-purple-200/80',
    borderHover: 'hover:border-purple-300',
    titleEn: 'Student Internships',
    titleKm: 'កម្មសិក្សាសម្រាប់និស្សិត',
    subtitleEn: 'Paid & academic placements across Cambodian banks, telecoms, NGOs, and tech hubs.',
    subtitleKm: 'ឱកាសកម្មសិក្សានៅធនាគារ ក្រុមហ៊ុនទូរគមនាគមន៍ អង្គការ និងមជ្ឈមណ្ឌលបច្ចេកវិទ្យា។',
    bulletsEn: [
      'Student-friendly schedules & mentorship',
      'Real engineering, design & data projects',
      'High conversion to full-time graduate offers',
    ],
    bulletsKm: [
      'ម៉ោងធ្វើការបត់បែនតាមការសិក្សា និងមានអ្នកណែនាំ',
      'គម្រោងជាក់ស្តែងផ្នែកសូហ្វវែរ ទិន្នន័យ និងរចនា',
      'ឱកាសបន្តក្លាយជាបុគ្គលិកពេញម៉ោងក្រោយបញ្ចប់',
    ],
    ctaEn: 'Filter Internships',
    ctaKm: 'ស្វែងរកកម្មសិក្សា',
  },
  {
    id: 'upskilling',
    icon: Sparkles,
    accentBg: 'bg-emerald-50',
    accentText: 'text-emerald-600',
    badgeCls: 'bg-emerald-100/80 text-emerald-800 border-emerald-200/80',
    borderHover: 'hover:border-emerald-300',
    titleEn: 'Upskilling & Bootcamps',
    titleKm: 'វគ្គបណ្តុះបណ្តាល & Bootcamp',
    subtitleEn: 'Intensive AI, Cloud, Cybersecurity, and Digital Skills accelerators and workshops.',
    subtitleKm: 'វគ្គសិក្សាជំនាញ AI, Cloud, សន្តិសុខសាយប័រ និងជំនាញឌីជីថលរយៈពេលខ្លី។',
    bulletsEn: [
      'Hands-on capstones & portfolio building',
      'Industry-recognized certificates',
      'Sponsored seats & scholarship waivers',
    ],
    bulletsKm: [
      'អនុវត្តគម្រោងផ្ទាល់ និងកសាងស្នាដៃ Portfolio',
      'វិញ្ញាបនបត្រទទួលស្គាល់ដោយវិស័យឧស្សាហកម្ម',
      'មានអាហារូបករណ៍ និងវគ្គសិក្សាឥតគិតថ្លៃ',
    ],
    ctaEn: 'Filter Upskilling',
    ctaKm: 'ស្វែងរកវគ្គបណ្តុះបណ្តាល',
  },
  {
    id: 'school_work',
    icon: BookOpen,
    accentBg: 'bg-indigo-50',
    accentText: 'text-indigo-600',
    badgeCls: 'bg-indigo-100/80 text-indigo-800 border-indigo-200/80',
    borderHover: 'hover:border-indigo-300',
    titleEn: 'School Work & Research',
    titleKm: 'កិច្ចការសាលា & ស្រាវជ្រាវ',
    subtitleEn: 'Faculty-posted lab assistantships, thesis projects, and university cohort assignments.',
    subtitleKm: 'គម្រោងស្រាវជ្រាវមន្ទីរពិសោធន៍ ជំនួយការបង្រៀន និងកិច្ចការសាលាពីសាស្ត្រាចារ្យ។',
    bulletsEn: [
      'Academic credits & monthly lab stipends',
      'Direct professor supervision & co-authorship',
      'Tailored to Year 2–4 & graduate cohorts',
    ],
    bulletsKm: [
      'ទទួលបានក្រេឌីតសិក្សា និងប្រាក់ឧបត្ថម្ភមន្ទីរពិសោធន៍',
      'ដឹកនាំផ្ទាល់ដោយសាស្ត្រាចារ្យ និងក្រុមស្រាវជ្រាវ',
      'សមស្របសម្រាប់និស្សិតឆ្នាំទី២-៤ និងអនុបណ្ឌិត',
    ],
    ctaEn: 'Filter School Work',
    ctaKm: 'ស្វែងរកកិច្ចការសាលា',
  },
];

export const OpportunityTracksSection: React.FC<OpportunityTracksSectionProps> = ({
  language = 'en',
  categoryCounts = {},
  onSelectCategory,
}) => {
  const isKm = language === 'km';

  return (
    <section className="py-14 bg-slate-50 border-t border-b border-slate-200/80">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
        {/* Section Header */}
        <div className="text-center max-w-3xl mx-auto space-y-2.5">
          <div className="inline-flex items-center space-x-1.5 px-3 py-1 rounded-full bg-blue-50 text-blue-700 border border-blue-200/80 text-xs font-bold">
            <Compass className="w-3.5 h-3.5 text-blue-600" />
            <span>
              {isKm ? 'ស្វែងយល់ពីប្រភេទឱកាសទាំង ៥ នៅលើវេទិកា' : 'Explore Opportunity Categories in Depth'}
            </span>
          </div>

          <h2 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
            {isKm
              ? 'ព័ត៌មានលម្អិតសម្រាប់ការងារ អាហារូបករណ៍ កម្មសិក្សា និងការអភិវឌ្ឍជំនាញ'
              : 'Every Pathway Explained: Jobs, Scholarships, Internships & More'}
          </h2>

          <p className="text-xs sm:text-sm text-slate-500 font-medium">
            {isKm
              ? 'ជ្រើសរើសប្រភេទណាមួយខាងក្រោមដើម្បីចម្រោះបញ្ជីឱកាសខាងលើ ឬបន្តទៅកាន់ទំព័រតាមដាន និងកម្រងឱកាសពិសេស។'
              : 'Pick a track below to filter the live catalog above, or jump straight into your dedicated tracker and faculty-curated workspaces.'}
          </p>
        </div>

        {/* 6-Card Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {TRACKS.map((track, idx) => {
            const Icon = track.icon;
            const count = categoryCounts[track.id];
            const bullets = isKm ? track.bulletsKm : track.bulletsEn;
            return (
              <motion.div
                key={track.id}
                initial={{ opacity: 0, y: 12 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.3, delay: idx * 0.05 }}
                className={`bg-white rounded-3xl border border-slate-200/90 ${track.borderHover} p-6 shadow-2xs hover:shadow-lg transition-all flex flex-col justify-between space-y-5`}
              >
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <div
                      className={`w-11 h-11 rounded-2xl ${track.accentBg} ${track.accentText} flex items-center justify-center shrink-0`}
                    >
                      <Icon className="w-5 h-5" />
                    </div>
                    {count !== undefined && (
                      <span className={`px-2.5 py-0.5 rounded-full border text-[0.7rem] font-extrabold ${track.badgeCls}`}>
                        {isKm ? `${count} ឱកាស` : `${count} live`}
                      </span>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <h3 className="text-base font-black text-slate-900 tracking-tight">
                      {isKm ? track.titleKm : track.titleEn}
                    </h3>
                    <p className="text-xs text-slate-500 font-medium leading-relaxed">
                      {isKm ? track.subtitleKm : track.subtitleEn}
                    </p>
                  </div>

                  <ul className="space-y-2 pt-2 border-t border-slate-100 text-xs text-slate-600">
                    {bullets.map((b) => (
                      <li key={b} className="flex items-start space-x-2">
                        <CheckCircle2 className={`w-3.5 h-3.5 shrink-0 mt-0.5 ${track.accentText}`} />
                        <span>{b}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <button
                  type="button"
                  onClick={() => onSelectCategory?.(track.id)}
                  className="w-full py-2.5 px-4 rounded-2xl bg-slate-100 hover:bg-slate-900 text-slate-800 hover:text-white text-xs font-bold transition-colors flex items-center justify-center space-x-1.5"
                >
                  <span>{isKm ? track.ctaKm : track.ctaEn}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </motion.div>
            );
          })}

          {/* 6th Card: Companion Workspace Routes */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.3, delay: 0.25 }}
            className="bg-gradient-to-br from-slate-900 via-indigo-950 to-blue-900 text-white rounded-3xl border border-slate-800 p-6 shadow-md flex flex-col justify-between space-y-5"
          >
            <div className="space-y-3">
              <div className="inline-flex items-center space-x-1.5 px-2.5 py-1 rounded-full bg-white/10 border border-white/15 text-[0.7rem] font-bold text-blue-200">
                <Sparkles className="w-3 h-3 text-amber-300" />
                <span>{isKm ? 'ទំព័រការងារផ្ទាល់ខ្លួន' : 'Dedicated Workspaces'}</span>
              </div>

              <h3 className="text-base font-black tracking-tight">
                {isKm
                  ? 'គ្រប់គ្រងពាក្យស្នើសុំ និងកម្រងឱកាសពិសេស'
                  : 'Track Applications & Browse Faculty Collections'}
              </h3>

              <p className="text-xs text-slate-300 leading-relaxed font-medium">
                {isKm
                  ? 'ប្រើប្រាស់ទំព័រតាមដានការដាក់ពាក្យ (Kanban) ឬស្វែងរកកម្រងឱកាសដែលបានចងក្រងដោយសាស្ត្រាចារ្យ និងមន្ត្រីការងារ។'
                  : 'Organize deadlines in your personal pipeline board or explore curated opportunity bundles shared by university advisors.'}
              </p>
            </div>

            <div className="space-y-2.5 pt-2">
              <Link
                href="/applications"
                className="w-full py-2.5 px-4 rounded-2xl bg-white hover:bg-blue-50 text-slate-900 text-xs font-extrabold transition-colors flex items-center justify-between"
              >
                <span className="flex items-center space-x-2">
                  <LayoutDashboard className="w-4 h-4 text-purple-600" />
                  <span>{isKm ? 'កម្មវិធីតាមដានការដាក់ពាក្យ' : 'My Applications Tracker'}</span>
                </span>
                <ArrowRight className="w-3.5 h-3.5 text-slate-500" />
              </Link>

              <Link
                href="/curated"
                className="w-full py-2.5 px-4 rounded-2xl bg-white/10 hover:bg-white/20 text-white border border-white/15 text-xs font-extrabold transition-colors flex items-center justify-between"
              >
                <span className="flex items-center space-x-2">
                  <GraduationCap className="w-4 h-4 text-emerald-300" />
                  <span>{isKm ? 'កម្រងឱកាសពីគ្រូ & មន្ត្រីការងារ' : 'Curated Faculty Lists'}</span>
                </span>
                <ArrowRight className="w-3.5 h-3.5 text-blue-200" />
              </Link>
            </div>
          </motion.div>
        </div>
      </div>
    </section>
  );
};
