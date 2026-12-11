'use client';

import React, { useEffect, useState } from 'react';
import Image from 'next/image';
import { motion, AnimatePresence } from 'framer-motion';
import { Language } from '@/types';
import { CambodiaPartnerSlider } from '@/components/CambodiaPartnerSlider';
import {
  MapPin,
  Globe2,
  Building2,
  ShieldCheck,
  Zap,
  GraduationCap,
  Plane,
  ArrowRight,
  Compass,
  Sparkles,
  ArrowLeftRight,
} from 'lucide-react';

export type CareerPerspective = 'local' | 'international';

interface GlobalLocalShowcaseSectionProps {
  language?: Language;
  onExploreScope?: (scope: CareerPerspective) => void;
}

interface PerspectiveHighlight {
  icon: React.ComponentType<{ className?: string }>;
  titleEn: string;
  titleKm: string;
  descEn: string;
  descKm: string;
}

interface PerspectiveConfig {
  id: CareerPerspective;
  image: string;
  imageAltEn: string;
  imageAltKm: string;
  tabEn: string;
  tabKm: string;
  eyebrowEn: string;
  eyebrowKm: string;
  locationPillEn: string;
  locationPillKm: string;
  captionTitleEn: string;
  captionTitleKm: string;
  captionBadgeEn: string;
  captionBadgeKm: string;
  titleEn: string;
  titleKm: string;
  descEn: string;
  descKm: string;
  ctaEn: string;
  ctaKm: string;
  statBadgeEn: string;
  statBadgeKm: string;
  switchLabelEn: string;
  switchLabelKm: string;
  highlights: PerspectiveHighlight[];
}

const PERSPECTIVES: Record<CareerPerspective, PerspectiveConfig> = {
  local: {
    id: 'local',
    image: '/images/career-local-cambodia.svg',
    imageAltEn: 'Young Cambodian professionals collaborating in a modern Phnom Penh office overlooking the skyline',
    imageAltKm: 'យុវជន និងអ្នកជំនាញបច្ចេកវិទ្យាកម្ពុជាធ្វើការរួមគ្នានៅការិយាល័យទំនើបក្នុងរាជធានីភ្នំពេញ',
    tabEn: 'In Cambodia',
    tabKm: 'នៅកម្ពុជា',
    eyebrowEn: 'Domestic Career Growth',
    eyebrowKm: 'ឱកាសការងារក្នុងស្រុក',
    locationPillEn: 'Phnom Penh · Siem Reap · 25 Provinces',
    locationPillKm: 'ភ្នំពេញ · សៀមរាប · ២៥ រាជធានី-ខេត្ត',
    captionTitleEn: 'Build Your Career Close to Home',
    captionTitleKm: 'កសាងអាជីពនៅលើទឹកដីកម្ពុជា',
    captionBadgeEn: 'NSSF · Khmer & English',
    captionBadgeKm: 'ប.ស.ស · ខ្មែរ & អង់គ្លេស',
    titleEn: 'Launch High-Impact Tech & Corporate Careers in Cambodia',
    titleKm: 'ចាប់ផ្តើមអាជីពបច្ចេកវិទ្យា និងធុរកិច្ចឈានមុខនៅកម្ពុជា',
    descEn:
      'Step straight into verified jobs, paid internships, and university bootcamps across Phnom Penh and every province — with transparent benefits and local employer connections.',
    descKm:
      'ស្វែងរកការងារផ្ទៀងផ្ទាត់រួច កម្មសិក្សាមានប្រាក់ឧបត្ថម្ភ និងវគ្គបណ្តុះបណ្តាលនៅភ្នំពេញ និងតាមបណ្តាខេត្ត ជាមួយព័ត៌មានអត្ថប្រយោជន៍ច្បាស់លាស់។',
    ctaEn: 'Explore Cambodia Opportunities',
    ctaKm: 'ស្វែងរកឱកាសនៅកម្ពុជា',
    statBadgeEn: 'Local Verified',
    statBadgeKm: 'ផ្ទៀងផ្ទាត់ក្នុងស្រុក',
    switchLabelEn: 'Switch to Abroad',
    switchLabelKm: 'ប្តូរទៅក្រៅប្រទេស',
    highlights: [
      {
        icon: Building2,
        titleEn: 'Top Local Employers & Banks',
        titleKm: 'ក្រុមហ៊ុន និងធនាគារឈានមុខក្នុងស្រុក',
        descEn: 'Direct roles from leading FinTech, telecom, NGO, and software engineering teams.',
        descKm: 'មុខតំណែងផ្ទាល់ពីវិស័យ FinTech ទូរគមនាគមន៍ អង្គការ និងក្រុមហ៊ុនសូហ្វវែរ។',
      },
      {
        icon: ShieldCheck,
        titleEn: 'Local Benefits & Province Filters',
        titleKm: 'តម្រងខេត្ត-ក្រុង និងអត្ថប្រយោជន៍',
        descEn: 'Filter by NSSF coverage, transport/meal allowances, and hybrid work setups.',
        descKm: 'ស្វែងរកតាមអត្ថប្រយោជន៍ ប.ស.ស ប្រាក់ឧបត្ថម្ភធ្វើដំណើរ និងការងារ Hybrid។',
      },
      {
        icon: Zap,
        titleEn: 'Campus-to-Career Pathways',
        titleKm: 'ស្ពានតភ្ជាប់ពីសាកលវិទ្យាល័យទៅការងារ',
        descEn: 'Curated internships and entry-level roles tailored for Cambodian graduates.',
        descKm: 'កម្មសិក្សា និងការងារដំបូងដែលរៀបចំឡើងសម្រាប់និស្សិតទើបបញ្ចប់ការសិក្សា។',
      },
    ],
  },
  international: {
    id: 'international',
    image: '/images/career-abroad-global.svg',
    imageAltEn: 'Cambodian graduate collaborating with an international team at a global university innovation hub',
    imageAltKm: 'និស្សិតកម្ពុជាធ្វើការជាមួយក្រុមអន្តរជាតិនៅមជ្ឈមណ្ឌលសាកលវិទ្យាល័យសកល',
    tabEn: 'Abroad & Global',
    tabKm: 'ក្រៅប្រទេស & សកល',
    eyebrowEn: 'Global Mobility & Scholarships',
    eyebrowKm: 'អាហារូបករណ៍ និងការងារអន្តរជាតិ',
    locationPillEn: 'UK · Japan · Australia · Singapore',
    locationPillKm: 'អង់គ្លេស · ជប៉ុន · អូស្ត្រាលី · សិង្ហបុរី',
    captionTitleEn: 'Take Your Talent Across Borders',
    captionTitleKm: 'នាំសមត្ថភាពរបស់អ្នកទៅកាន់ឆាកអន្តរជាតិ',
    captionBadgeEn: 'Fully Funded · Visa Support',
    captionBadgeKm: 'អាហារូបករណ៍ពេញលេញ · ទិដ្ឋាការ',
    titleEn: 'Unlock Fully Funded Scholarships & Remote Global Roles',
    titleKm: 'បើកទ្វារទៅកាន់អាហារូបករណ៍ពេញលេញ និងការងារអន្តរជាតិ',
    descEn:
      'Compare overseas master’s fellowships, embassy-sponsored study tracks, and international remote tech roles with clear IELTS, stipend, and visa sponsorship filters.',
    descKm:
      'ប្រៀបធៀបអាហារូបករណ៍ស្ថានទូត កម្មវិធីស្រាវជ្រាវក្រៅប្រទេស និងការងារពីចម្ងាយអន្តរជាតិ ជាមួយតម្រងលក្ខខណ្ឌភាសា និងទិដ្ឋាការ។',
    ctaEn: 'Explore Abroad Opportunities',
    ctaKm: 'ស្វែងរកឱកាសក្រៅប្រទេស',
    statBadgeEn: 'Global Reach',
    statBadgeKm: 'ឱកាសទូទាំងសកល',
    switchLabelEn: 'Switch to Cambodia',
    switchLabelKm: 'ប្តូរទៅកម្ពុជា',
    highlights: [
      {
        icon: GraduationCap,
        titleEn: 'Fully Funded Embassy Scholarships',
        titleKm: 'អាហារូបករណ៍ស្ថានទូតពេញលេញ',
        descEn: 'Chevening, MEXT, Australia Awards, and global research grants in one place.',
        descKm: 'ប្រមូលផ្តុំអាហារូបករណ៍ Chevening, MEXT, Australia Awards និងជំនួយស្រាវជ្រាវ។',
      },
      {
        icon: Plane,
        titleEn: 'Visa Sponsorship & Stipend Clarity',
        titleKm: 'ព័ត៌មានទិដ្ឋាការ និងប្រាក់ឧបត្ថម្ភច្បាស់លាស់',
        descEn: 'Instantly filter listings offering relocation, monthly stipends, and tuition waivers.',
        descKm: 'ចម្រោះរកឱកាសដែលផ្តល់ការឧបត្ថម្ភទិដ្ឋាការ ថ្លៃស្នាក់នៅ និងប្រាក់ឧបត្ថម្ភប្រចាំខែ។',
      },
      {
        icon: Globe2,
        titleEn: 'Borderless Remote Tech Careers',
        titleKm: 'ការងារបច្ចេកវិទ្យាពីចម្ងាយគ្មានព្រំដែន',
        descEn: 'Connect with international engineering teams hiring remotely from Southeast Asia.',
        descKm: 'តភ្ជាប់ជាមួយក្រុមហ៊ុនបច្ចេកវិទ្យាអន្តរជាតិដែលជ្រើសរើសបុគ្គលិកធ្វើការពីចម្ងាយ។',
      },
    ],
  },
};

const AUTO_CYCLE_MS = 7000;

export const GlobalLocalShowcaseSection: React.FC<GlobalLocalShowcaseSectionProps> = ({
  language = 'en',
  onExploreScope,
}) => {
  const [activePerspective, setActivePerspective] = useState<CareerPerspective>('local');
  const [isHovered, setIsHovered] = useState(false);
  const [isAutoPaused, setIsAutoPaused] = useState(false);

  const current = PERSPECTIVES[activePerspective];
  const oppositeId: CareerPerspective = activePerspective === 'local' ? 'international' : 'local';
  const opposite = PERSPECTIVES[oppositeId];

  useEffect(() => {
    if (isHovered || isAutoPaused) return;
    const timer = setInterval(() => {
      setActivePerspective((prev) => (prev === 'local' ? 'international' : 'local'));
    }, AUTO_CYCLE_MS);
    return () => clearInterval(timer);
  }, [isHovered, isAutoPaused]);

  const handleManualSelect = (perspective: CareerPerspective) => {
    setIsAutoPaused(true);
    setActivePerspective(perspective);
  };

  return (
    <section
      aria-label={
        language === 'km'
          ? 'ទស្សនវិស័យការងារក្នុងស្រុក និងក្រៅប្រទេស និងដៃគូកម្ពុជា'
          : 'Local & Abroad Career Perspectives and Cambodian Partner Companies'
      }
      className="py-14 bg-white border-b border-slate-200/80 relative overflow-hidden"
    >
      {/* Subtle Background Ambient Glow */}
      <div
        aria-hidden="true"
        className="absolute -top-24 right-0 w-96 h-96 bg-blue-100/35 blur-3xl rounded-full pointer-events-none"
      />
      <div
        aria-hidden="true"
        className="absolute bottom-24 -left-20 w-80 h-80 bg-indigo-100/30 blur-3xl rounded-full pointer-events-none"
      />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12 relative">
        {/* Section Header + Perspective Switcher */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="space-y-2.5 max-w-2xl">
            <div className="inline-flex items-center space-x-1.5 px-3 py-1 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200/80 text-xs font-bold">
              <Compass className="w-3.5 h-3.5 text-indigo-600" />
              <span>
                {language === 'km'
                  ? 'ទស្សនវិស័យការងារក្នុងស្រុក និងក្រៅប្រទេស'
                  : 'Local & Global Perspectives'}
              </span>
            </div>

            <h2 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
              {language === 'km'
                ? 'វេទិកាតែមួយ៖ អាជីពនៅកម្ពុជា និងឱកាសនៅក្រៅប្រទេស'
                : 'One Platform. Careers in Cambodia & Opportunities Abroad'}
            </h2>

            <p className="text-xs sm:text-sm text-slate-500 font-medium">
              {language === 'km'
                ? 'ស្វែងយល់ពីទិដ្ឋភាពការងារក្នុងស្រុកជាមួយក្រុមហ៊ុនឈានមុខ ឬឈោងចាប់អាហារូបករណ៍ និងការងារសកល។'
                : 'Switch between local opportunities across Cambodia’s growing tech hub and fully funded international pathways.'}
            </p>
          </div>

          {/* Interactive Perspective Switcher */}
          <div
            role="tablist"
            aria-label={language === 'km' ? 'ជ្រើសរើសទស្សនវិស័យ' : 'Career perspective switcher'}
            className="inline-flex items-center p-1.5 rounded-2xl bg-slate-100/90 border border-slate-200/80 shadow-2xs w-full sm:w-auto self-start lg:self-auto"
          >
            {(['local', 'international'] as const).map((id) => {
              const item = PERSPECTIVES[id];
              const isSelected = activePerspective === id;
              const Icon = id === 'local' ? MapPin : Globe2;
              return (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => handleManualSelect(id)}
                  className={`relative px-4 py-2 rounded-xl text-xs font-extrabold transition-colors flex flex-1 sm:flex-initial items-center justify-center space-x-2 ${
                    isSelected ? 'text-white' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {isSelected && (
                    <motion.span
                      layoutId="careerPerspectivePill"
                      transition={{ type: 'spring', stiffness: 380, damping: 32 }}
                      className={`absolute inset-0 rounded-xl shadow-sm ${
                        id === 'local'
                          ? 'bg-gradient-to-r from-blue-600 to-indigo-600'
                          : 'bg-gradient-to-r from-indigo-600 to-emerald-600'
                      }`}
                    />
                  )}
                  <Icon className="w-3.5 h-3.5 relative z-10" />
                  <span className="relative z-10">
                    {language === 'km' ? item.tabKm : item.tabEn}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Split Animated Visual Showcase */}
        <div
          className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center"
          onMouseEnter={() => setIsHovered(true)}
          onMouseLeave={() => setIsHovered(false)}
        >
          {/* Visual Stage */}
          <div className="lg:col-span-7">
            <div className="h-[280px] sm:h-[380px] lg:h-[420px] relative rounded-3xl overflow-hidden border border-slate-200/80 shadow-xl shadow-slate-200/60 bg-slate-100">
              <AnimatePresence mode="wait">
                <motion.div
                  key={current.id}
                  initial={{ opacity: 0, scale: 1.04 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.98 }}
                  transition={{ duration: 0.55, ease: 'easeOut' }}
                  className="absolute inset-0"
                >
                  <motion.div
                    initial={{ scale: 1.02 }}
                    animate={{ scale: 1.06 }}
                    transition={{ duration: 7, ease: 'easeInOut' }}
                    className="relative w-full h-full"
                  >
                    <Image
                      unoptimized
                      src={current.image}
                      alt={language === 'km' ? current.imageAltKm : current.imageAltEn}
                      fill
                      sizes="(max-width: 1024px) 100vw, 58vw"
                      className="object-cover"
                    />
                  </motion.div>
                </motion.div>
              </AnimatePresence>

              {/* Dark Bottom Gradient Overlay for Crisp Contrast */}
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-gradient-to-t from-slate-950/80 via-slate-900/20 to-slate-900/10 pointer-events-none"
              />

              {/* Top-Left Animated Location Pill */}
              <motion.div
                key={`loc-${current.id}`}
                initial={{ opacity: 0, y: -10, scale: 0.95 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ type: 'spring', stiffness: 320, damping: 24, delay: 0.1 }}
                className="absolute top-4 left-4 z-10"
              >
                <motion.div
                  animate={{ y: [0, -3, 0] }}
                  transition={{ duration: 4.2, repeat: Infinity, ease: 'easeInOut' }}
                  className="inline-flex items-center space-x-2 px-3.5 py-1.5 rounded-full bg-white/90 backdrop-blur-md border border-white/80 shadow-md text-xs font-extrabold text-slate-900"
                >
                  <span className="relative flex h-2 w-2">
                    <span
                      className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${
                        current.id === 'local' ? 'bg-blue-500' : 'bg-emerald-500'
                      }`}
                    />
                    <span
                      className={`relative inline-flex rounded-full h-2 w-2 ${
                        current.id === 'local' ? 'bg-blue-600' : 'bg-emerald-600'
                      }`}
                    />
                  </span>
                  <span>
                    {language === 'km' ? current.locationPillKm : current.locationPillEn}
                  </span>
                </motion.div>
              </motion.div>

              {/* Bottom-Left Glassmorphic Perspective Caption Card */}
              <motion.div
                key={`cap-${current.id}`}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ type: 'spring', stiffness: 280, damping: 24, delay: 0.15 }}
                className="absolute bottom-4 left-4 right-4 sm:right-auto sm:max-w-xs z-10"
              >
                <div className="p-3.5 rounded-2xl bg-slate-950/65 backdrop-blur-md border border-white/20 text-white space-y-1.5 shadow-lg">
                  <div className="inline-flex items-center space-x-1.5 px-2.5 py-0.5 rounded-full bg-white/15 text-[0.7rem] font-bold text-blue-100">
                    <Sparkles className="w-3 h-3 text-amber-300" />
                    <span>
                      {language === 'km' ? current.captionBadgeKm : current.captionBadgeEn}
                    </span>
                  </div>
                  <p className="text-xs sm:text-sm font-extrabold leading-snug">
                    {language === 'km' ? current.captionTitleKm : current.captionTitleEn}
                  </p>
                </div>
              </motion.div>

              {/* Bottom-Right Opposite Perspective Preview Switcher */}
              <button
                type="button"
                onClick={() => handleManualSelect(opposite.id)}
                className="hidden sm:flex items-center space-x-2.5 p-2 pr-3 rounded-2xl bg-white/95 hover:bg-white backdrop-blur-md border border-white/80 shadow-lg absolute bottom-4 right-4 z-10 group transition-all hover:-translate-y-0.5"
              >
                <div className="relative w-14 h-10 rounded-xl overflow-hidden border border-slate-200 shrink-0">
                  <Image
                    unoptimized
                    src={opposite.image}
                    alt={language === 'km' ? opposite.tabKm : opposite.tabEn}
                    width={56}
                    height={40}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                  />
                </div>
                <div className="text-left">
                  <div className="flex items-center space-x-1 text-[0.68rem] font-bold text-blue-600 uppercase tracking-wide">
                    <ArrowLeftRight className="w-3 h-3" />
                    <span>{language === 'km' ? current.switchLabelKm : current.switchLabelEn}</span>
                  </div>
                  <p className="text-xs font-extrabold text-slate-900 leading-tight">
                    {language === 'km' ? opposite.tabKm : opposite.tabEn}
                  </p>
                </div>
              </button>

              {/* Subtle Auto-Cycle Progress Indicator */}
              {!isHovered && !isAutoPaused && (
                <div
                  aria-hidden="true"
                  className="absolute bottom-0 left-0 right-0 h-1 bg-white/20 z-20"
                >
                  <motion.div
                    key={`progress-${current.id}`}
                    initial={{ scaleX: 0 }}
                    animate={{ scaleX: 1 }}
                    transition={{ duration: AUTO_CYCLE_MS / 1000, ease: 'linear' }}
                    style={{ transformOrigin: 'left' }}
                    className={`h-full ${
                      current.id === 'local'
                        ? 'bg-gradient-to-r from-blue-400 to-indigo-400'
                        : 'bg-gradient-to-r from-emerald-400 to-cyan-400'
                    }`}
                  />
                </div>
              )}
            </div>
          </div>

          {/* Perspective Details Panel */}
          <div className="lg:col-span-5">
            <AnimatePresence mode="wait">
              <motion.div
                key={`panel-${current.id}`}
                initial={{ opacity: 0, x: 14 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -14 }}
                transition={{ duration: 0.3, ease: 'easeOut' }}
                className="space-y-6"
              >
                <div className="space-y-3">
                  <span
                    className={`inline-flex items-center space-x-1.5 px-3 py-1 rounded-full text-xs font-extrabold border ${
                      current.id === 'local'
                        ? 'bg-blue-50 text-blue-700 border-blue-200/80'
                        : 'bg-emerald-50 text-emerald-700 border-emerald-200/80'
                    }`}
                  >
                    {current.id === 'local' ? (
                      <MapPin className="w-3.5 h-3.5" />
                    ) : (
                      <Globe2 className="w-3.5 h-3.5" />
                    )}
                    <span>{language === 'km' ? current.eyebrowKm : current.eyebrowEn}</span>
                  </span>

                  <h3 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight leading-snug">
                    {language === 'km' ? current.titleKm : current.titleEn}
                  </h3>

                  <p className="text-xs sm:text-sm text-slate-600 leading-relaxed font-medium">
                    {language === 'km' ? current.descKm : current.descEn}
                  </p>
                </div>

                {/* 3 Animated Highlight Items */}
                <div className="space-y-3">
                  {current.highlights.map((item, idx) => {
                    const HighlightIcon = item.icon;
                    return (
                      <motion.div
                        key={item.titleEn}
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.25, delay: 0.08 * idx }}
                        className="p-3.5 rounded-2xl bg-slate-50/80 border border-slate-200/80 flex items-start space-x-3"
                      >
                        <div
                          className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border ${
                            current.id === 'local'
                              ? 'bg-blue-50 text-blue-600 border-blue-200/80'
                              : 'bg-emerald-50 text-emerald-600 border-emerald-200/80'
                          }`}
                        >
                          <HighlightIcon className="w-4 h-4" />
                        </div>
                        <div className="space-y-0.5">
                          <h4 className="text-xs font-extrabold text-slate-900">
                            {language === 'km' ? item.titleKm : item.titleEn}
                          </h4>
                          <p className="text-[0.75rem] text-slate-500 font-medium leading-relaxed">
                            {language === 'km' ? item.descKm : item.descEn}
                          </p>
                        </div>
                      </motion.div>
                    );
                  })}
                </div>

                {/* Action Row */}
                <div className="pt-1 flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => onExploreScope?.(current.id)}
                    className={`px-5 py-3 rounded-2xl text-white text-xs font-extrabold shadow-sm flex items-center space-x-2 transition-all hover:-translate-y-0.5 ${
                      current.id === 'local'
                        ? 'bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700'
                        : 'bg-gradient-to-r from-indigo-600 to-emerald-600 hover:from-indigo-700 hover:to-emerald-700'
                    }`}
                  >
                    <span>{language === 'km' ? current.ctaKm : current.ctaEn}</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>

                  <span className="inline-flex items-center space-x-1.5 px-3.5 py-2.5 rounded-2xl bg-slate-100 border border-slate-200/80 text-xs font-bold text-slate-700">
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                    <span>{language === 'km' ? current.statBadgeKm : current.statBadgeEn}</span>
                  </span>
                </div>
              </motion.div>
            </AnimatePresence>
          </div>
        </div>

        {/* Integrated Collaborating Cambodian Companies Slider */}
        <CambodiaPartnerSlider language={language} />
      </div>
    </section>
  );
};
