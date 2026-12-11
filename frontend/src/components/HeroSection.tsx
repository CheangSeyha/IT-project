'use client';

import React, { useState, useEffect } from 'react';
import Image from 'next/image';
import { motion, AnimatePresence } from 'framer-motion';
import { OpportunityCategory, LocationType, Language } from '@/types';
import { CustomSelect, SelectOption } from '@/components/CustomSelect';
import {
  Search,
  MapPin,
  Briefcase,
  GraduationCap,
  Award,
  Compass,
  Sparkles,
  TrendingUp,
  X,
  ArrowRight,
  ShieldCheck,
  Zap,
  Globe2,
  BookOpen,
  Plane,
  Pause,
  Play,
  CheckCircle2,
} from 'lucide-react';

interface HeroSectionProps {
  searchQuery: string;
  setSearchQuery: (query: string) => void;
  selectedCategory: OpportunityCategory | 'all';
  setSelectedCategory: (cat: OpportunityCategory | 'all') => void;
  locationScope: LocationType | 'all';
  setLocationScope: (scope: LocationType | 'all') => void;
  totalCount: number;
  categoryCounts?: Record<OpportunityCategory | 'all', number>;
  language: Language;
  onSearchSubmit?: () => void;
}

interface HeroChapter {
  id: 'career' | 'scholarship' | 'bootcamp';
  image: string;
  imageAltEn: string;
  imageAltKm: string;
  tabEn: string;
  tabKm: string;
  pillEn: string;
  pillKm: string;
  captionTitleEn: string;
  captionTitleKm: string;
  captionDescEn: string;
  captionDescKm: string;
  targetCategory: OpportunityCategory;
  card: {
    code: string;
    badgeBg: string;
    org: string;
    metaEn: string;
    metaKm: string;
    matchEn: string;
    matchKm: string;
    matchTone: string;
    title: string;
    highlightEn: string;
    highlightKm: string;
    highlightColor: string;
    tagEn: string;
    tagKm: string;
  };
}

const HERO_CHAPTERS: HeroChapter[] = [
  {
    id: 'career',
    image: '/images/hero-cambodia-hub.png',
    imageAltEn: 'Young Cambodian software engineers collaborating in a modern Phnom Penh tech office',
    imageAltKm: 'វិស្វករសូហ្វវែរវ័យក្មេងកម្ពុជាធ្វើការរួមគ្នានៅការិយាល័យបច្ចេកវិទ្យាក្នុងរាជធានីភ្នំពេញ',
    tabEn: 'Jobs & Internships',
    tabKm: 'ការងារ & កម្មសិក្សា',
    pillEn: 'Phnom Penh • Tech & Banking',
    pillKm: 'ភ្នំពេញ • បច្ចេកវិទ្យា & ធនាគារ',
    captionTitleEn: 'Verified Tech Careers & Paid Internships',
    captionTitleKm: 'ការងារបច្ចេកវិទ្យា និងកម្មសិក្សាផ្លូវការក្នុងស្រុក',
    captionDescEn: 'Aggregated directly from CamHR, BongThom, and top Cambodian FinTech employers.',
    captionDescKm: 'ប្រមូលផ្តុំផ្ទាល់ពី CamHR, BongThom និងក្រុមហ៊ុន FinTech ឈានមុខនៅកម្ពុជា។',
    targetCategory: 'job',
    card: {
      code: 'WB',
      badgeBg: 'bg-blue-600',
      org: 'Wing Bank Plc',
      metaEn: 'Phnom Penh • Hybrid',
      metaKm: 'ភ្នំពេញ • ចម្រុះ',
      matchEn: '96% Match',
      matchKm: 'ត្រូវគ្នា 96%',
      matchTone: 'bg-emerald-50 text-emerald-700 border-emerald-200/80',
      title: 'Senior Full-Stack Developer',
      highlightEn: '$1,200 - $2,000 / mo',
      highlightKm: '$1,200 - $2,000 / ខែ',
      highlightColor: 'text-blue-700',
      tagEn: 'FastAPI',
      tagKm: 'FastAPI',
    },
  },
  {
    id: 'scholarship',
    image: '/images/hero-global-fellowships.png',
    imageAltEn: 'Cambodian graduate scholar smiling with international peers at a global university campus',
    imageAltKm: 'និស្សិតអាហារូបករណ៍កម្ពុជានិយាយជាមួយមិត្តភក្តិអន្តរជាតិនៅបរិវេណសាកលវិទ្យាល័យសកល',
    tabEn: 'Global Scholarships',
    tabKm: 'អាហារូបករណ៍សកល',
    pillEn: 'UK · Japan · Australia · Global',
    pillKm: 'អង់គ្លេស · ជប៉ុន · អូស្ត្រាលី',
    captionTitleEn: 'Fully Funded Global Fellowships',
    captionTitleKm: 'អាហារូបករណ៍សិក្សានៅបរទេសពេញលេញ',
    captionDescEn: 'Track Chevening, MEXT, Australia Awards, and visa-sponsored study grants.',
    captionDescKm: 'តាមដានអាហារូបករណ៍ Chevening, MEXT, Australia Awards និងការធានាទិដ្ឋាការ។',
    targetCategory: 'scholarship',
    card: {
      code: 'UK',
      badgeBg: 'bg-indigo-600',
      org: 'Foreign Office (UK)',
      metaEn: 'London • Full Fellowship',
      metaKm: 'ឡុងដ៍ • អាហារូបករណ៍ពេញលេញ',
      matchEn: '92% Fit',
      matchKm: 'សមស្រប 92%',
      matchTone: 'bg-indigo-50 text-indigo-700 border-indigo-200/80',
      title: 'Chevening Master’s Scholarship 2027',
      highlightEn: '100% Fully Funded',
      highlightKm: 'ឧបត្ថម្ភពេញលេញ 100%',
      highlightColor: 'text-emerald-700',
      tagEn: 'Visa Sponsored',
      tagKm: 'ធានាទិដ្ឋាការ',
    },
  },
  {
    id: 'bootcamp',
    image: '/images/hero-ai-bootcamp.png',
    imageAltEn: 'Cambodian tech students collaborating in a modern AI and cloud innovation bootcamp lab',
    imageAltKm: 'និស្សិតបច្ចេកវិទ្យាកម្ពុជាសហការគ្នានៅមន្ទីរពិសោធន៍ AI និង Cloud Bootcamp ទំនើប',
    tabEn: 'AI Bootcamps',
    tabKm: 'វគ្គបណ្តុះបណ្តាល AI',
    pillEn: 'CADT · MoEYS · RUPP · ITC',
    pillKm: 'CADT · ក្រសួងអប់រំ · សាកលវិទ្យាល័យ',
    captionTitleEn: 'AI Bootcamps & Campus Upskilling',
    captionTitleKm: 'វគ្គបណ្តុះបណ្តាល AI & គម្រោងស្រាវជ្រាវ',
    captionDescEn: 'Hands-on cloud, cybersecurity, and university research tracks with grants.',
    captionDescKm: 'កម្មវិធី Cloud, សន្តិសុខសាយប័រ និងការស្រាវជ្រាវសាកលវិទ្យាល័យជាមួយជំនួយសិក្សា។',
    targetCategory: 'upskilling',
    card: {
      code: 'AI',
      badgeBg: 'bg-emerald-600',
      org: 'CADT Innovation Lab',
      metaEn: 'Phnom Penh • Cohort 2026',
      metaKm: 'ភ្នំពេញ • ជំនាន់ ២០២៦',
      matchEn: '94% Fit',
      matchKm: 'សមស្រប 94%',
      matchTone: 'bg-emerald-50 text-emerald-700 border-emerald-200/80',
      title: 'AI & Cloud Engineering Bootcamp',
      highlightEn: 'Full Tuition Grant',
      highlightKm: 'អាហារូបករណ៍សិក្សា 100%',
      highlightColor: 'text-emerald-700',
      tagEn: 'Certificate',
      tagKm: 'វិញ្ញាបនបត្រ',
    },
  },
];

const CHAPTER_CYCLE_MS = 5500;

export const HeroSection: React.FC<HeroSectionProps> = ({
  searchQuery,
  setSearchQuery,
  selectedCategory,
  setSelectedCategory,
  locationScope,
  setLocationScope,
  totalCount,
  categoryCounts,
  language,
  onSearchSubmit,
}) => {
  // Rotating animated headlines
  const dynamicRoles = [
    { en: 'Career Opportunities', km: 'ការងារបច្ចេកវិទ្យា', gradient: 'from-blue-600 via-indigo-600 to-violet-600' },
    { en: 'Tech Internships', km: 'កម្មសិក្សាឌីជីថល', gradient: 'from-purple-600 via-indigo-600 to-blue-600' },
    { en: 'Global Scholarships', km: 'អាហារូបករណ៍អន្តរជាតិ', gradient: 'from-amber-600 via-rose-600 to-indigo-600' },
    { en: 'AI & Cloud Bootcamps', km: 'វគ្គបណ្តុះបណ្តាល AI & Cloud', gradient: 'from-emerald-600 via-teal-600 to-blue-600' },
  ];

  const [roleIndex, setRoleIndex] = useState(0);
  const [chapterIndex, setChapterIndex] = useState(0);
  const [isShowcaseHovered, setIsShowcaseHovered] = useState(false);
  const [isShowcasePaused, setIsShowcasePaused] = useState(false);

  // Rotating search placeholders
  const placeholderQueries = [
    language === 'km' ? "ស្វែងរក: 'Python, FastAPI, Next.js'..." : "Try: 'Python, FastAPI, Next.js'...",
    language === 'km' ? "ស្វែងរក: 'អាហារូបករណ៍ Chevening UK'..." : "Try: 'Chevening Master scholarship'...",
    language === 'km' ? "ស្វែងរក: 'កម្មសិក្សា Flutter Mobile'..." : "Try: 'Flutter mobile banking intern'...",
    language === 'km' ? "ស្វែងរក: 'CADT AI Bootcamp'..." : "Try: 'CADT AI Bootcamp MoEYS'...",
    language === 'km' ? "ស្វែងរក: 'រាជធានីភ្នំពេញ hybrid'..." : "Try: 'Phnom Penh remote or hybrid'...",
  ];
  const [placeholderIndex, setPlaceholderIndex] = useState(0);

  useEffect(() => {
    const roleTimer = setInterval(() => {
      setRoleIndex((prev) => (prev + 1) % dynamicRoles.length);
    }, 3200);

    const placeholderTimer = setInterval(() => {
      setPlaceholderIndex((prev) => (prev + 1) % placeholderQueries.length);
    }, 3800);

    return () => {
      clearInterval(roleTimer);
      clearInterval(placeholderTimer);
    };
  }, [dynamicRoles.length, placeholderQueries.length]);

  useEffect(() => {
    if (isShowcaseHovered || isShowcasePaused) return;
    const chapterTimer = setInterval(() => {
      setChapterIndex((prev) => (prev + 1) % HERO_CHAPTERS.length);
    }, CHAPTER_CYCLE_MS);
    return () => clearInterval(chapterTimer);
  }, [isShowcaseHovered, isShowcasePaused]);

  const activeChapter = HERO_CHAPTERS[chapterIndex];

  const popularKeywords = [
    'Python',
    'FastAPI',
    'Flutter',
    'IELTS',
    'Full Scholarship',
    'Phnom Penh',
    'CADT',
  ];

  const locationOptions: SelectOption<LocationType | 'all'>[] = [
    {
      value: 'all',
      label: language === 'km' ? 'គ្រប់ទីតាំងទាំងអស់' : 'All Regions',
      icon: <Globe2 className="w-3.5 h-3.5" />,
    },
    {
      value: 'local',
      label: language === 'km' ? 'កម្ពុជា (ក្នុងស្រុក)' : 'Cambodia (Local)',
      icon: <MapPin className="w-3.5 h-3.5" />,
    },
    {
      value: 'international',
      label: language === 'km' ? 'ក្រៅប្រទេស (អន្តរជាតិ)' : 'International (Overseas)',
      icon: <Plane className="w-3.5 h-3.5" />,
    },
  ];

  const categories = [
    {
      id: 'all' as const,
      label: language === 'km' ? 'ទាំងអស់' : 'All Categories',
      icon: Compass,
      color: 'text-slate-600',
      count: categoryCounts?.all ?? totalCount,
    },
    {
      id: 'job' as const,
      label: language === 'km' ? 'ការងារ' : 'Jobs',
      icon: Briefcase,
      color: 'text-blue-600',
      count: categoryCounts?.job,
    },
    {
      id: 'internship' as const,
      label: language === 'km' ? 'កម្មសិក្សា' : 'Internships',
      icon: GraduationCap,
      color: 'text-purple-600',
      count: categoryCounts?.internship,
    },
    {
      id: 'scholarship' as const,
      label: language === 'km' ? 'អាហារូបករណ៍' : 'Scholarships',
      icon: Award,
      color: 'text-amber-600',
      count: categoryCounts?.scholarship,
    },
    {
      id: 'upskilling' as const,
      label: language === 'km' ? 'វគ្គបណ្តុះបណ្តាល' : 'Upskilling & Bootcamps',
      icon: Sparkles,
      color: 'text-emerald-600',
      count: categoryCounts?.upskilling,
    },
    {
      id: 'school_work' as const,
      label: language === 'km' ? 'កិច្ចការសាលា' : 'School Work & Research',
      icon: BookOpen,
      color: 'text-indigo-600',
      count: categoryCounts?.school_work,
    },
  ];

  return (
    <div className="relative overflow-hidden bg-gradient-to-b from-blue-50/80 via-indigo-50/20 to-slate-50 pt-10 pb-12 px-4 sm:px-6 lg:px-8 border-b border-slate-200/70">
      {/* Dynamic Animated Ambient Background Orbs */}
      <div className="absolute inset-0 pointer-events-none -z-10 overflow-hidden">
        {/* Subtle engineering grid texture */}
        <div className="absolute inset-0 bg-[linear-gradient(to_right,#3b82f60a_1px,transparent_1px),linear-gradient(to_bottom,#3b82f60a_1px,transparent_1px)] bg-[size:36px_36px] [mask-image:radial-gradient(ellipse_75%_55%_at_50%_0%,#000_70%,transparent_100%)]" />

        {/* Floating Orb 1 (Blue/Cyan) */}
        <motion.div
          animate={{
            scale: [1, 1.25, 1],
            x: [0, 40, 0],
            y: [0, -30, 0],
          }}
          transition={{
            duration: 12,
            repeat: Infinity,
            ease: 'easeInOut',
          }}
          className="absolute -top-32 left-1/4 w-[550px] h-[350px] bg-gradient-to-tr from-blue-400/20 via-cyan-300/20 to-indigo-400/15 rounded-full blur-3xl opacity-75"
        />

        {/* Floating Orb 2 (Violet/Purple) */}
        <motion.div
          animate={{
            scale: [1.2, 1, 1.2],
            x: [0, -40, 0],
            y: [0, 35, 0],
          }}
          transition={{
            duration: 14,
            repeat: Infinity,
            ease: 'easeInOut',
          }}
          className="absolute -top-24 right-1/4 w-[500px] h-[320px] bg-gradient-to-tr from-indigo-400/20 via-violet-400/20 to-pink-400/15 rounded-full blur-3xl opacity-75"
        />

        {/* Floating Orb 3 (Emerald/Teal Accent) */}
        <motion.div
          animate={{
            scale: [1, 1.15, 1],
            x: [0, 25, 0],
            y: [0, 20, 0],
          }}
          transition={{
            duration: 10,
            repeat: Infinity,
            ease: 'easeInOut',
          }}
          className="absolute top-48 left-1/2 -translate-x-1/2 w-[400px] h-[250px] bg-gradient-to-r from-emerald-300/15 via-teal-300/15 to-blue-300/15 rounded-full blur-3xl opacity-60"
        />
      </div>

      <div className="max-w-7xl mx-auto relative z-20">
        {/* Top Split Zone: Left Copy + Right Interactive Visual Showcase */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
          {/* Left Column: Headline & Value Proposition */}
          <div className="lg:col-span-6 text-center lg:text-left">
            {/* Shimmering Live Status Pill Badge */}
            <div className="relative inline-flex flex-wrap items-center justify-center lg:justify-start gap-x-2 gap-y-0.5 max-w-full px-4 py-1.5 rounded-full bg-white/90 backdrop-blur-md border border-blue-200/80 text-xs font-medium text-slate-700 mb-5 shadow-xs hover:border-blue-300 transition-all cursor-default overflow-hidden">
              <div className="absolute inset-0 w-1/2 h-full bg-gradient-to-r from-transparent via-white/50 to-transparent skew-x-12 animate-shimmer pointer-events-none" />
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
              </span>
              <span className="font-semibold text-slate-900">
                {language === 'km' ? 'ប្រព័ន្ធប្រមូលឱកាសផ្ទាល់ ២០២៦' : 'Live Opportunity Pipeline'}
              </span>
              <span className="text-slate-300 hidden sm:inline">|</span>
              <span className="text-blue-700 font-semibold text-[0.75rem]">
                {language === 'km'
                  ? 'ការងារ កម្មសិក្សា & អាហារូបករណ៍'
                  : 'Cambodia & Global Fellowships'}
              </span>
            </div>

            {/* Dynamic Animated Headline with Word Rotator */}
            <h1
              className={`text-3xl sm:text-5xl lg:text-[3.25rem] text-slate-950 ${
                language === 'km'
                  ? 'font-bold tracking-normal leading-[1.3] sm:leading-[1.25]'
                  : 'font-black tracking-tight leading-[1.15] sm:leading-[1.1]'
              }`}
            >
              <span className="block">{language === 'km' ? 'ស្វែងរកឱកាស' : 'Find Your Next'}</span>
              <span
                className={`relative flex items-center justify-center lg:justify-start overflow-hidden max-w-full text-[0.72em] sm:text-[0.82em] lg:text-[0.86em] ${
                  language === 'km' ? 'h-[1.6em] leading-[1.5]' : 'h-[1.32em]'
                }`}
              >
                <AnimatePresence mode="wait" initial={false}>
                  <motion.span
                    key={roleIndex}
                    initial={{ y: 24, opacity: 0, filter: 'blur(4px)' }}
                    animate={{ y: 0, opacity: 1, filter: 'blur(0px)' }}
                    exit={{ y: -24, opacity: 0, filter: 'blur(4px)' }}
                    transition={{ duration: 0.45, ease: 'easeOut' }}
                    className={`block whitespace-nowrap bg-gradient-to-r ${dynamicRoles[roleIndex].gradient} bg-clip-text text-transparent ${
                      language === 'km' ? 'font-bold tracking-normal' : ''
                    }`}
                  >
                    {language === 'km' ? dynamicRoles[roleIndex].km : dynamicRoles[roleIndex].en}
                  </motion.span>
                </AnimatePresence>
              </span>
            </h1>

            {/* Hero Subtitle */}
            <p className="mt-4 text-sm sm:text-base text-slate-600 max-w-xl mx-auto lg:mx-0 leading-relaxed font-normal">
              {language === 'km'
                ? 'ប្រមូលផ្តុំទិន្នន័យស្វ័យប្រវត្តពីគេហទំព័រការងារក្នុងស្រុក និងស្ថាប័នអន្តរជាតិ គ្មានទិន្នន័យស្ទួន និងងាយស្រួលដាក់ពាក្យស្នើសុំ។'
                : 'Automated crawler pipeline indexing verified postings from CamHR, BongThom, CADT, and global university boards with instant tracking and direct apply links.'}
            </p>

            {/* Concise 3-item Proof Strip */}
            <div className="mt-5 flex flex-wrap items-center justify-center lg:justify-start gap-2.5 text-xs font-semibold text-slate-700">
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/85 border border-slate-200/80 shadow-2xs">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                <span>
                  {language === 'km'
                    ? `${totalCount}+ ឱកាសបានផ្ទៀងផ្ទាត់`
                    : `${totalCount}+ Verified Listings`}
                </span>
              </span>
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/85 border border-slate-200/80 shadow-2xs">
                <Globe2 className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                <span>{language === 'km' ? 'ក្នុង និងក្រៅប្រទេស' : 'Local & Overseas'}</span>
              </span>
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/85 border border-slate-200/80 shadow-2xs">
                <Sparkles className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                <span>{language === 'km' ? 'ផ្គូផ្គងជំនាញឆ្លាតវៃ' : 'AI Skill Match'}</span>
              </span>
            </div>
          </div>

          {/* Right Column: Interactive "What It's All About" Visual Reel Showcase */}
          <div className="lg:col-span-6 space-y-3">
            <div
              onMouseEnter={() => setIsShowcaseHovered(true)}
              onMouseLeave={() => setIsShowcaseHovered(false)}
              className="relative rounded-3xl overflow-hidden border border-white/80 shadow-[0_24px_60px_-15px_rgba(30,58,138,0.2)] bg-slate-900 h-[310px] sm:h-[370px] lg:h-[395px]"
            >
              {/* Animated Editorial Photo Reel */}
              <AnimatePresence mode="wait">
                <motion.div
                  key={activeChapter.id}
                  initial={{ opacity: 0, scale: 1.04 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.98 }}
                  transition={{ duration: 0.55, ease: 'easeOut' }}
                  className="absolute inset-0"
                >
                  <motion.div
                    initial={{ scale: 1.01 }}
                    animate={{ scale: 1.06 }}
                    transition={{ duration: CHAPTER_CYCLE_MS / 1000, ease: 'easeInOut' }}
                    className="relative w-full h-full"
                  >
                    <Image
                      unoptimized
                      src={activeChapter.image}
                      alt={language === 'km' ? activeChapter.imageAltKm : activeChapter.imageAltEn}
                      fill
                      priority
                      sizes="(max-width: 1024px) 100vw, 50vw"
                      className="object-cover"
                    />
                  </motion.div>
                </motion.div>
              </AnimatePresence>

              {/* Editorial Contrast Scrim */}
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-900/30 to-slate-950/30 pointer-events-none"
              />

              {/* Top Story Progress Segments */}
              <div className="absolute top-3 left-4 right-4 z-20 flex items-center gap-1.5">
                {HERO_CHAPTERS.map((chap, idx) => {
                  const isCurrent = idx === chapterIndex;
                  const isPassed = idx < chapterIndex;
                  return (
                    <button
                      key={chap.id}
                      type="button"
                      onClick={() => setChapterIndex(idx)}
                      aria-label={language === 'km' ? `មើលជំពូក ${chap.tabKm}` : `Show ${chap.tabEn}`}
                      className="flex-1 h-1.5 rounded-full bg-white/30 overflow-hidden cursor-pointer hover:bg-white/45 transition-colors"
                    >
                      {isCurrent && !isShowcaseHovered && !isShowcasePaused ? (
                        <motion.span
                          key={`prog-${activeChapter.id}`}
                          initial={{ scaleX: 0 }}
                          animate={{ scaleX: 1 }}
                          transition={{ duration: CHAPTER_CYCLE_MS / 1000, ease: 'linear' }}
                          style={{ transformOrigin: 'left' }}
                          className="block h-full w-full bg-white rounded-full"
                        />
                      ) : (
                        <span
                          className={`block h-full rounded-full transition-all ${
                            isCurrent || isPassed ? 'w-full bg-white' : 'w-0 bg-white'
                          }`}
                        />
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Top-Left Location / Context Pill + Top-Right Play/Pause Toggle */}
              <div className="absolute top-7 left-4 right-4 z-20 flex items-center justify-between gap-2">
                <div className="inline-flex items-center space-x-2 px-3 py-1.5 rounded-full bg-slate-950/60 backdrop-blur-md border border-white/25 text-white text-[0.72rem] font-bold shadow-sm">
                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse shrink-0" />
                  <span className="truncate">
                    {language === 'km' ? activeChapter.pillKm : activeChapter.pillEn}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => setIsShowcasePaused((prev) => !prev)}
                  aria-label={
                    isShowcasePaused
                      ? language === 'km'
                        ? 'ចាក់បន្តរូបភាពបង្ហាញ'
                        : 'Play showcase reel'
                      : language === 'km'
                      ? 'ផ្អាករូបភាពបង្ហាញ'
                      : 'Pause showcase reel'
                  }
                  className="w-8 h-8 rounded-full bg-slate-950/60 hover:bg-slate-950/80 backdrop-blur-md border border-white/25 text-white flex items-center justify-center transition-colors shrink-0"
                >
                  {isShowcasePaused ? <Play className="w-3.5 h-3.5 ml-0.5" /> : <Pause className="w-3.5 h-3.5" />}
                </button>
              </div>

              {/* Bottom Caption + Interactive Floating Teaser Card */}
              <div className="absolute bottom-4 left-4 right-4 z-20 flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                {/* Bottom-Left Narrative Caption */}
                <AnimatePresence mode="wait">
                  <motion.div
                    key={`cap-${activeChapter.id}`}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.3 }}
                    className="space-y-1 max-w-xs"
                  >
                    <h2 className="text-sm sm:text-base font-extrabold text-white leading-snug drop-shadow-xs">
                      {language === 'km' ? activeChapter.captionTitleKm : activeChapter.captionTitleEn}
                    </h2>
                    <p className="text-[0.72rem] text-slate-200/95 leading-relaxed line-clamp-2">
                      {language === 'km' ? activeChapter.captionDescKm : activeChapter.captionDescEn}
                    </p>
                  </motion.div>
                </AnimatePresence>

                {/* Bottom-Right Interactive Live Opportunity Card */}
                <AnimatePresence mode="wait">
                  <motion.button
                    key={`card-${activeChapter.id}`}
                    type="button"
                    onClick={() => setSelectedCategory(activeChapter.targetCategory)}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    transition={{ duration: 0.3 }}
                    whileHover={{ y: -2, scale: 1.02 }}
                    className="hidden sm:flex w-64 text-left bg-white/95 hover:bg-white backdrop-blur-xl border border-white/90 p-3 rounded-2xl shadow-xl flex-col space-y-1.5 cursor-pointer shrink-0 transition-shadow"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center space-x-2 min-w-0">
                        <div
                          className={`w-6 h-6 rounded-lg ${activeChapter.card.badgeBg} text-white flex items-center justify-center font-bold text-[0.65rem] shrink-0`}
                        >
                          {activeChapter.card.code}
                        </div>
                        <div className="min-w-0">
                          <p className="text-[0.72rem] font-bold text-slate-900 leading-tight truncate">
                            {activeChapter.card.org}
                          </p>
                          <p className="text-[0.62rem] text-slate-500 font-medium truncate">
                            {language === 'km' ? activeChapter.card.metaKm : activeChapter.card.metaEn}
                          </p>
                        </div>
                      </div>
                      <span
                        className={`inline-flex items-center space-x-1 px-1.5 py-0.5 rounded-full whitespace-nowrap shrink-0 text-[0.65rem] font-bold border ${activeChapter.card.matchTone}`}
                      >
                        <span className="w-1.5 h-1.5 rounded-full bg-current" />
                        <span>{language === 'km' ? activeChapter.card.matchKm : activeChapter.card.matchEn}</span>
                      </span>
                    </div>
                    <p className="text-xs font-bold text-slate-800 line-clamp-1">{activeChapter.card.title}</p>
                    <div className="flex items-center justify-between text-[0.68rem] text-slate-500 pt-1 border-t border-slate-100">
                      <span className={`font-semibold ${activeChapter.card.highlightColor}`}>
                        {language === 'km' ? activeChapter.card.highlightKm : activeChapter.card.highlightEn}
                      </span>
                      <span className="px-1.5 py-0.5 rounded bg-slate-100 font-mono text-slate-600">
                        {language === 'km' ? activeChapter.card.tagKm : activeChapter.card.tagEn}
                      </span>
                    </div>
                  </motion.button>
                </AnimatePresence>
              </div>
            </div>

            {/* Interactive 3-Pillar Chapter Switcher Strip */}
            <div className="grid grid-cols-3 gap-2">
              {HERO_CHAPTERS.map((chap, idx) => {
                const isSelected = idx === chapterIndex;
                return (
                  <button
                    key={chap.id}
                    type="button"
                    onClick={() => setChapterIndex(idx)}
                    className={`px-3 py-2 rounded-2xl text-xs font-bold transition-all border text-center truncate ${
                      isSelected
                        ? 'bg-slate-900 text-white border-slate-900 shadow-sm'
                        : 'bg-white/85 hover:bg-white text-slate-600 hover:text-slate-900 border-slate-200/80'
                    }`}
                  >
                    {language === 'km' ? chap.tabKm : chap.tabEn}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Bottom Command Zone: Search Bar, Trending Tags, Category Tabs & Trust Badges */}
        <div className="max-w-5xl mx-auto mt-8 lg:mt-10 text-center">
          {/* Elevated Command-Style Search Bar with Dynamic Placeholder */}
          <div className="relative group">
            <div className="absolute -inset-1 bg-gradient-to-r from-blue-500/25 via-indigo-500/25 to-violet-500/25 rounded-3xl blur-xl opacity-80 group-hover:opacity-100 transition duration-300 -z-10" />

            <div className="bg-white/95 backdrop-blur-xl p-2 sm:p-2.5 rounded-2xl sm:rounded-3xl shadow-[0_16px_40px_-12px_rgba(30,58,138,0.12),0_2px_8px_rgba(15,23,42,0.04)] border border-slate-200/90 hover:border-blue-400/80 focus-within:border-blue-500 focus-within:ring-4 focus-within:ring-blue-500/10 transition-all flex flex-col sm:flex-row items-center gap-2">
              {/* Keyword Input Box */}
              <div className="flex items-center flex-1 w-full px-2.5 sm:px-3 py-1">
                <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0 mr-2.5 shadow-2xs group-hover:bg-blue-100 transition-colors">
                  <Search className="w-4 h-4" />
                </div>
                <input
                  type="search"
                  aria-label={language === 'km' ? 'ស្វែងរកឱកាស' : 'Search opportunities'}
                  placeholder={placeholderQueries[placeholderIndex]}
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && onSearchSubmit) {
                      onSearchSubmit();
                    }
                  }}
                  className="w-full bg-transparent text-sm font-semibold text-slate-800 placeholder-slate-400 focus:outline-none transition-all"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="p-1.5 rounded-full text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors shrink-0 mr-1"
                    title={language === 'km' ? 'សម្អាតការស្វែងរក' : 'Clear search'}
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {/* Vertical Separator */}
              <div className="h-7 w-[1px] bg-slate-200 hidden sm:block" />

              {/* Location Scope Quick Selector (CustomSelect) */}
              <div className="w-full sm:w-auto px-1.5 sm:px-1 py-0.5 flex items-center justify-between sm:justify-start">
                <CustomSelect<LocationType | 'all'>
                  value={locationScope}
                  onChange={setLocationScope}
                  options={locationOptions}
                  variant="ghost"
                  size="sm"
                  leadingIcon={<MapPin className="w-4 h-4 text-indigo-500 shrink-0" />}
                  dropdownClassName="min-w-[220px]"
                  ariaLabel={language === 'km' ? 'វិសាលភាពទីតាំង' : 'Location scope'}
                  className="w-full sm:w-auto"
                />
              </div>

              {/* Primary Search Button */}
              <button
                type="button"
                onClick={() => {
                  if (onSearchSubmit) onSearchSubmit();
                }}
                className="w-full sm:w-auto px-5 py-2.5 bg-gradient-to-r from-blue-600 via-indigo-600 to-blue-600 hover:from-blue-700 hover:to-indigo-700 text-white text-xs font-bold rounded-xl sm:rounded-2xl shadow-sm hover:shadow-md hover:shadow-blue-500/25 active:scale-95 transition-all duration-200 flex items-center justify-center space-x-2 shrink-0"
              >
                <span>{language === 'km' ? 'ស្វែងរក' : 'Search'}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Interactive Trending Tag Suggestions */}
            <div className="mt-3.5 flex flex-wrap items-center justify-center gap-1.5 text-xs text-slate-500">
              <div className="inline-flex items-center space-x-1 text-slate-500 font-semibold text-[0.75rem] mr-1">
                <TrendingUp className="w-3.5 h-3.5 text-blue-500" />
                <span>{language === 'km' ? 'ពាក្យពេញនិយម:' : 'Trending:'}</span>
              </div>
              {popularKeywords.map((kw, idx) => {
                const isSelected = searchQuery.toLowerCase().includes(kw.toLowerCase());
                return (
                  <motion.button
                    key={idx}
                    type="button"
                    whileHover={{ scale: 1.05 }}
                    whileTap={{ scale: 0.95 }}
                    onClick={() => {
                      if (isSelected) {
                        setSearchQuery('');
                      } else {
                        setSearchQuery(kw);
                      }
                    }}
                    className={`px-3 py-1 rounded-full text-[0.75rem] font-semibold transition-all duration-150 active:scale-95 ${
                      isSelected
                        ? 'bg-blue-600 text-white shadow-xs border border-blue-600'
                        : 'bg-white/85 hover:bg-white text-slate-700 hover:text-blue-600 border border-slate-200/80 hover:border-blue-300 shadow-2xs'
                    }`}
                  >
                    #{kw}
                  </motion.button>
                );
              })}
            </div>
          </div>

          {/* Category Segmented Filter Tabs */}
          <div className="mt-7 flex flex-wrap items-center justify-center gap-2">
            <div className="inline-flex flex-wrap items-center justify-center p-1.5 bg-slate-200/50 backdrop-blur-md rounded-2xl border border-slate-200/70 gap-1.5 shadow-xs">
              {categories.map((cat) => {
                const Icon = cat.icon;
                const isActive = selectedCategory === cat.id;
                return (
                  <motion.button
                    key={cat.id}
                    type="button"
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.98 }}
                    onClick={() => setSelectedCategory(cat.id)}
                    className={`relative px-4 py-2 rounded-xl text-xs font-bold transition-all duration-150 flex items-center space-x-2 ${
                      isActive
                        ? 'bg-slate-900 text-white shadow-md shadow-slate-900/25 border border-slate-900'
                        : 'bg-white text-slate-700 hover:text-slate-950 hover:bg-slate-50 border border-slate-200/80 shadow-xs'
                    }`}
                  >
                    <span className="flex items-center space-x-2">
                      <Icon className={`w-3.5 h-3.5 shrink-0 ${isActive ? 'text-white' : cat.color}`} />
                      <span>{cat.label}</span>
                      {cat.count !== undefined && (
                        <span
                          className={`text-[0.7rem] px-1.5 py-0.5 rounded-full font-bold transition-colors ${
                            isActive
                              ? 'bg-white/20 text-white'
                              : 'bg-slate-100 text-slate-600 border border-slate-200/60'
                          }`}
                        >
                          {cat.count}
                        </span>
                      )}
                    </span>
                  </motion.button>
                );
              })}
            </div>
          </div>

          {/* Value Proposition Highlights / Trust Badges */}
          <div className="mt-8 pt-7 border-t border-slate-200/60 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4">
            <div className="flex items-center space-x-2.5 p-2.5 rounded-xl bg-white/60 backdrop-blur-xs border border-slate-200/60 text-left hover:bg-white/80 transition-colors">
              <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                <Zap className="w-4 h-4" />
              </div>
              <div>
                <p className="text-xs font-bold text-slate-800">
                  {language === 'km' ? 'ប្រមូលស្វ័យប្រវត្ត' : 'Auto-Aggregated'}
                </p>
                <p className="text-[0.7rem] text-slate-500 font-medium">
                  {language === 'km' ? 'ប្រភពការងារ & ស្ថាប័នផ្លូវការ' : 'CamHR, BongThom, CADT'}
                </p>
              </div>
            </div>

            <div className="flex items-center space-x-2.5 p-2.5 rounded-xl bg-white/60 backdrop-blur-xs border border-slate-200/60 text-left hover:bg-white/80 transition-colors">
              <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                <ShieldCheck className="w-4 h-4" />
              </div>
              <div>
                <p className="text-xs font-bold text-slate-800">
                  {language === 'km' ? 'គ្មានទិន្នន័យស្ទួន' : 'Zero Duplicates'}
                </p>
                <p className="text-[0.7rem] text-slate-500 font-medium">
                  {language === 'km' ? 'ត្រួតពិនិត្យភាពត្រឹមត្រូវខ្ពស់' : 'Strict anti-spam hashing'}
                </p>
              </div>
            </div>

            <div className="flex items-center space-x-2.5 p-2.5 rounded-xl bg-white/60 backdrop-blur-xs border border-slate-200/60 text-left hover:bg-white/80 transition-colors">
              <div className="w-8 h-8 rounded-lg bg-purple-50 text-purple-600 flex items-center justify-center shrink-0">
                <Sparkles className="w-4 h-4" />
              </div>
              <div>
                <p className="text-xs font-bold text-slate-800">
                  {language === 'km' ? 'ផ្គូផ្គងឆ្លាតវៃ' : 'Smart Match'}
                </p>
                <p className="text-[0.7rem] text-slate-500 font-medium">
                  {language === 'km' ? 'តាមជំនាញ និងប្រវត្តិរូប' : 'Skills & profile fit score'}
                </p>
              </div>
            </div>

            <div className="flex items-center space-x-2.5 p-2.5 rounded-xl bg-white/60 backdrop-blur-xs border border-slate-200/60 text-left hover:bg-white/80 transition-colors">
              <div className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
                <Globe2 className="w-4 h-4" />
              </div>
              <div>
                <p className="text-xs font-bold text-slate-800">
                  {language === 'km' ? 'ក្នុង & ក្រៅប្រទេស' : 'Global Pipeline'}
                </p>
                <p className="text-[0.7rem] text-slate-500 font-medium">
                  {language === 'km' ? 'កម្ពុជា អង់គ្លេស ជប៉ុន អូស្ត្រាលី' : 'Cambodia, UK, Japan, AU'}
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
