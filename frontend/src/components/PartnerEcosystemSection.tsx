'use client';

import React from 'react';
import Image from 'next/image';
import { motion } from 'framer-motion';
import { Language } from '@/types';
import {
  ShieldCheck,
  CheckCircle2,
} from 'lucide-react';

interface PartnerEcosystemSectionProps {
  language?: Language;
}

interface PartnerLogo {
  src: string;
  alt: string;
  wide?: boolean;
}

type PartnerCategory = 'university' | 'ministry' | 'international' | 'industry';

interface PartnerItem {
  name: string;
  category: PartnerCategory;
  logos: PartnerLogo[];
  badgeEn: string;
  badgeKm: string;
  descEn: string;
  descKm: string;
  highlight?: boolean;
}

const CATEGORY_STYLES: Record<
  PartnerCategory,
  { accent: string; badge: string; dot: string }
> = {
  university: {
    accent: 'from-purple-500 via-indigo-500 to-purple-400',
    badge: 'bg-purple-50/90 text-purple-700 border-purple-200/80',
    dot: 'bg-purple-500',
  },
  ministry: {
    accent: 'from-emerald-500 via-teal-500 to-emerald-400',
    badge: 'bg-emerald-50/90 text-emerald-700 border-emerald-200/80',
    dot: 'bg-emerald-500',
  },
  international: {
    accent: 'from-blue-500 via-sky-500 to-indigo-500',
    badge: 'bg-blue-50/90 text-blue-700 border-blue-200/80',
    dot: 'bg-blue-500',
  },
  industry: {
    accent: 'from-amber-500 via-orange-500 to-amber-400',
    badge: 'bg-amber-50/90 text-amber-700 border-amber-200/80',
    dot: 'bg-amber-500',
  },
};

const PARTNERS: PartnerItem[] = [
  {
    name: 'CADT',
    category: 'university',
    logos: [{ src: '/images/partners/cadt-icon.png', alt: 'CADT logo' }],
    badgeEn: 'Digital Academy',
    badgeKm: 'បណ្ឌិត្យសភាឌីជីថល',
    descEn: 'Cambodia Academy of Digital Technology • AI & Software Lab',
    descKm: 'បណ្ឌិត្យសភាបច្ចេកវិទ្យាឌីជីថលកម្ពុជា • មន្ទីរពិសោធន៍ AI & Software',
    highlight: true,
  },
  {
    name: 'RUPP',
    category: 'university',
    logos: [{ src: '/images/partners/rupp.png', alt: 'RUPP logo' }],
    badgeEn: 'Premier University',
    badgeKm: 'សាកលវិទ្យាល័យជាតិ',
    descEn: 'Royal University of Phnom Penh • FE & Science Bulletins',
    descKm: 'សាកលវិទ្យាល័យភូមិន្ទភ្នំពេញ • មហាវិទ្យាល័យវិស្វកម្ម & វិទ្យាសាស្ត្រ',
  },
  {
    name: 'MoEYS / MPTC',
    category: 'ministry',
    logos: [
      { src: '/images/partners/moeys.svg', alt: 'MoEYS logo' },
      { src: '/images/partners/mptc.svg', alt: 'MPTC logo' },
    ],
    badgeEn: 'Ministry Grant',
    badgeKm: 'អាហារូបករណ៍ក្រសួង',
    descEn: 'Digital Skills Development Fund & National Research Grants',
    descKm: 'មូលនិធិអភិវឌ្ឍន៍ជំនាញឌីជីថល និងជំនួយស្រាវជ្រាវថ្នាក់ជាតិ',
    highlight: true,
  },
  {
    name: 'Chevening UK',
    category: 'international',
    logos: [{ src: '/images/partners/chevening.png', alt: 'Chevening logo' }],
    badgeEn: 'UK Embassy',
    badgeKm: 'ស្ថានទូតអង់គ្លេស',
    descEn: 'Fully Funded UK Master’s Degrees for Cambodian Leaders',
    descKm: 'អាហារូបករណ៍ថ្នាក់អនុបណ្ឌិតពេញលេញនៅចក្រភពអង់គ្លេស',
  },
  {
    name: 'MEXT Japan',
    category: 'international',
    logos: [{ src: '/images/partners/mext.svg', alt: 'MEXT Japan logo', wide: true }],
    badgeEn: 'Japan Embassy',
    badgeKm: 'ស្ថានទូតជប៉ុន',
    descEn: 'Japanese Government Scholarships for Research & Undergrad',
    descKm: 'អាហារូបករណ៍រដ្ឋាភិបាលជប៉ុនសម្រាប់ថ្នាក់ស្រាវជ្រាវ & បរិញ្ញាបត្រ',
  },
  {
    name: 'ITC',
    category: 'university',
    logos: [{ src: '/images/partners/itc.png', alt: 'ITC logo' }],
    badgeEn: 'Tech Institute',
    badgeKm: 'វិទ្យាស្ថានបច្ចេកទេស',
    descEn: 'Institute of Technology of Cambodia • Engineering Internships',
    descKm: 'វិទ្យាស្ថានបច្ចេកវិទ្យាកម្ពុជា (តិចណូ) • កម្មសិក្សាវិស្វកម្ម',
  },
  {
    name: 'CamHR & BongThom',
    category: 'industry',
    logos: [
      { src: '/images/partners/camhr.png', alt: 'CamHR logo', wide: true },
      { src: '/images/partners/bongthom.png', alt: 'BongThom logo' },
    ],
    badgeEn: 'Direct Ingestion',
    badgeKm: 'ប្រភពការងារធំៗ',
    descEn: 'Verified local tech & corporate job crawlers synced every 6 hours',
    descKm: 'ប្រព័ន្ធស្រង់ទិន្នន័យការងារបច្ចេកវិទ្យាធ្វើបច្ចុប្បន្នភាពរៀងរាល់ ៦ ម៉ោង',
  },
  {
    name: 'Smart & Wing Bank',
    category: 'industry',
    logos: [
      { src: '/images/partners/smart-axiata.svg', alt: 'Smart Axiata logo', wide: true },
      { src: '/images/partners/wing-bank.svg', alt: 'Wing Bank logo', wide: true },
    ],
    badgeEn: 'FinTech Hubs',
    badgeKm: 'ក្រុមហ៊ុនឌីជីថល',
    descEn: 'Private sector technology traineeships & software internships',
    descKm: 'កម្មវិធីបណ្តុះបណ្តាលបច្ចេកវិទ្យា និងកម្មសិក្សាផ្នែក FinTech ឈានមុខ',
  },
];

export const PartnerEcosystemSection: React.FC<PartnerEcosystemSectionProps> = ({
  language = 'en',
}) => {
  return (
    <section className="py-16 bg-gradient-to-b from-slate-50/80 via-white to-slate-50/60 border-y border-slate-200/70 relative overflow-hidden">
      {/* Background Subtle Ambient Glow */}
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-3/4 h-36 bg-blue-100/35 blur-3xl -z-10 pointer-events-none rounded-full" />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
        {/* Section Header */}
        <div className="text-center space-y-2.5 max-w-3xl mx-auto">
          <div className="inline-flex items-center space-x-1.5 px-3 py-1 rounded-full bg-blue-50/90 text-blue-700 border border-blue-200/70 text-xs font-bold">
            <ShieldCheck className="w-3.5 h-3.5 text-blue-600" />
            <span>
              {language === 'km'
                ? 'ប្រព័ន្ធអេកូឡូស៊ីដៃគូស្ថាប័នផ្លូវការ'
                : 'Verified Institutional Network & Sponsors'}
            </span>
          </div>

          <h2 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
            {language === 'km'
              ? 'តភ្ជាប់និស្សិតកម្ពុជាជាមួយសាកលវិទ្យាល័យ ក្រសួង និងអាហារូបករណ៍ពិភពលោក'
              : 'Connecting Cambodian Talent with Premier Universities, Ministries & Embassies'}
          </h2>

          <p className="text-xs sm:text-sm text-slate-500 font-medium">
            {language === 'km'
              ? 'ទិន្នន័យស្រង់ចេញដោយផ្ទាល់ និងមានការផ្ទៀងផ្ទាត់ត្រឹមត្រូវពីប្រភពផ្លូវការ គ្មានការផ្សាយពាណិជ្ជកម្មក្លែងបន្លំ'
              : 'Automated ingestion and official postings from authorized career offices, government grants, and foreign diplomatic missions.'}
          </p>
        </div>

        {/* Partners Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
          {PARTNERS.map((partner, idx) => {
            const theme = CATEGORY_STYLES[partner.category];
            const isMultiLogo = partner.logos.length > 1;

            return (
              <motion.div
                key={partner.name}
                initial={{ opacity: 0, y: 12 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.35, delay: idx * 0.05 }}
                whileHover={{ y: -4, transition: { duration: 0.18 } }}
                className={`p-5 rounded-3xl bg-white border transition-all duration-200 flex flex-col justify-between gap-4 relative overflow-hidden group shadow-2xs hover:shadow-xl hover:shadow-slate-900/[0.06] ${
                  partner.highlight
                    ? 'border-blue-200/90 ring-1 ring-blue-500/10 hover:border-blue-300'
                    : 'border-slate-200/80 hover:border-slate-300'
                }`}
              >
                {/* Top Category Accent Strip */}
                <div
                  aria-hidden="true"
                  className={`h-1 absolute inset-x-0 top-0 bg-gradient-to-r ${theme.accent} opacity-70 group-hover:opacity-100 transition-opacity`}
                />

                {/* Top Row: Logos + Category Badge */}
                <div className="flex items-center justify-between gap-2.5 pt-0.5">
                  <div className="flex items-center gap-1.5 min-w-0">
                    {partner.logos.map((logo) =>
                      logo.wide ? (
                        <div
                          key={logo.src}
                          className={`${
                            isMultiLogo ? 'h-10 px-2.5 rounded-xl' : 'h-12 px-3 rounded-2xl'
                          } bg-slate-50/90 border border-slate-200/75 flex items-center justify-center shrink-0`}
                        >
                          <Image
                            unoptimized
                            src={logo.src}
                            alt={logo.alt}
                            width={isMultiLogo ? 66 : 112}
                            height={isMultiLogo ? 20 : 28}
                            className={`${
                              isMultiLogo ? 'h-5 max-w-[66px]' : 'h-7 max-w-[112px]'
                            } w-auto object-contain`}
                          />
                        </div>
                      ) : (
                        <div
                          key={logo.src}
                          className={`${
                            isMultiLogo ? 'w-10 h-10 rounded-xl' : 'w-12 h-12 rounded-2xl'
                          } bg-slate-50/90 border border-slate-200/75 p-1.5 flex items-center justify-center shrink-0`}
                        >
                          <Image
                            unoptimized
                            src={logo.src}
                            alt={logo.alt}
                            width={isMultiLogo ? 32 : 40}
                            height={isMultiLogo ? 32 : 40}
                            className="w-full h-full object-contain"
                          />
                        </div>
                      )
                    )}
                  </div>

                  <span
                    className={`whitespace-nowrap shrink-0 px-2.5 py-1 rounded-full text-[0.68rem] font-bold border ${theme.badge}`}
                  >
                    {language === 'km' ? partner.badgeKm : partner.badgeEn}
                  </span>
                </div>

                {/* Title & Description */}
                <div className="space-y-1.5 flex-1">
                  <h3 className="text-[0.95rem] font-extrabold text-slate-900 tracking-tight leading-snug">
                    {partner.name}
                  </h3>
                  <p className="text-xs text-slate-500 leading-relaxed font-medium">
                    {language === 'km' ? partner.descKm : partner.descEn}
                  </p>
                </div>

                {/* Footer */}
                <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-[0.72rem]">
                  <span className="inline-flex items-center gap-1.5 text-emerald-700 font-semibold">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                    <span>
                      {language === 'km' ? 'ប្រភពផ្លូវការផ្ទៀងផ្ទាត់រួច' : 'Authenticated Source'}
                    </span>
                  </span>
                  <span aria-hidden="true" className={`w-2 h-2 rounded-full ${theme.dot}`} />
                </div>
              </motion.div>
            );
          })}
        </div>
      </div>
    </section>
  );
};
