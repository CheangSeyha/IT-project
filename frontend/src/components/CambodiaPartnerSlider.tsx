'use client';

import React from 'react';
import Image from 'next/image';
import { Language } from '@/types';
import { Building2 } from 'lucide-react';

export interface CambodiaPartner {
  slug: string;
  name: string;
  logo: string;
  isSquareMark?: boolean;
  sectorEn: string;
  sectorKm: string;
  cityEn: string;
  cityKm: string;
}

export const CAMBODIA_PARTNERS: CambodiaPartner[] = [
  {
    slug: 'aba-bank',
    name: 'ABA Bank',
    logo: '/images/partners/aba-bank.png',
    isSquareMark: true,
    sectorEn: 'Digital Banking & FinTech',
    sectorKm: 'ធនាគារឌីជីថល & FinTech',
    cityEn: 'Phnom Penh',
    cityKm: 'ភ្នំពេញ',
  },
  {
    slug: 'smart-axiata',
    name: 'Smart Axiata',
    logo: '/images/partners/smart-axiata.svg',
    sectorEn: 'Telecom & Tech Academy',
    sectorKm: 'ទូរគមនាគមន៍ & បច្ចេកវិទ្យា',
    cityEn: 'Phnom Penh',
    cityKm: 'ភ្នំពេញ',
  },
  {
    slug: 'wing-bank',
    name: 'Wing Bank',
    logo: '/images/partners/wing-bank.svg',
    sectorEn: 'Mobile Payments & Engineering',
    sectorKm: 'សេវាទូទាត់ឌីជីថល & វិស្វកម្ម',
    cityEn: 'Phnom Penh',
    cityKm: 'ភ្នំពេញ',
  },
  {
    slug: 'acleda-bank',
    name: 'ACLEDA Bank',
    logo: '/images/partners/acleda-bank.png',
    isSquareMark: true,
    sectorEn: 'Commercial Banking & IT',
    sectorKm: 'ធនាគារពាណិជ្ជ & ព័ត៌មានវិទ្យា',
    cityEn: 'Nationwide',
    cityKm: 'ទូទាំងប្រទេស',
  },
  {
    slug: 'cellcard',
    name: 'Cellcard',
    logo: '/images/partners/cellcard.jpg',
    isSquareMark: true,
    sectorEn: '5G Connectivity & Cloud',
    sectorKm: 'បណ្តាញ 5G & Cloud',
    cityEn: 'Phnom Penh',
    cityKm: 'ភ្នំពេញ',
  },
  {
    slug: 'canadia-bank',
    name: 'Canadia Bank',
    logo: '/images/partners/canadia-bank.png',
    sectorEn: 'Corporate Finance & Data',
    sectorKm: 'ហិរញ្ញវត្ថុ & វិទ្យាសាស្ត្រទិន្នន័យ',
    cityEn: 'Phnom Penh',
    cityKm: 'ភ្នំពេញ',
  },
  {
    slug: 'metfone',
    name: 'Metfone',
    logo: '/images/partners/metfone.png',
    sectorEn: 'Telecom Infrastructure',
    sectorKm: 'ហេដ្ឋារចនាសម្ព័ន្ធទូរគមនាគមន៍',
    cityEn: 'Nationwide',
    cityKm: 'ទូទាំងប្រទេស',
  },
  {
    slug: 'chip-mong',
    name: 'Chip Mong',
    logo: '/images/partners/chip-mong.png',
    sectorEn: 'Enterprise & Retail Group',
    sectorKm: 'ពាណិជ្ជកម្ម & សហគ្រាសធំៗ',
    cityEn: 'Phnom Penh',
    cityKm: 'ភ្នំពេញ',
  },
  {
    slug: 'ezecom',
    name: 'Ezecom',
    logo: '/images/partners/ezecom.png',
    sectorEn: 'Enterprise Fiber & Cybersecurity',
    sectorKm: 'អ៊ីនធឺណិតល្បឿនលឿន & សន្តិសុខសាយប័រ',
    cityEn: 'Phnom Penh',
    cityKm: 'ភ្នំពេញ',
  },
  {
    slug: 'nham24',
    name: 'Nham24',
    logo: '/images/partners/nham24.jpg',
    isSquareMark: true,
    sectorEn: 'Super App & Logistics Tech',
    sectorKm: 'កម្មវិធីឌីជីថល & ដឹកជញ្ជូន',
    cityEn: 'Phnom Penh',
    cityKm: 'ភ្នំពេញ',
  },
  {
    slug: 'pathmazing',
    name: 'Pathmazing',
    logo: '/images/partners/pathmazing.svg',
    sectorEn: 'Software Engineering Studio',
    sectorKm: 'អភិវឌ្ឍន៍កម្មវិធី & AI',
    cityEn: 'Phnom Penh',
    cityKm: 'ភ្នំពេញ',
  },
  {
    slug: 'cadt',
    name: 'CADT',
    logo: '/images/partners/cadt.png',
    sectorEn: 'Digital Innovation & Research',
    sectorKm: 'បណ្ឌិត្យសភាបច្ចេកវិទ្យាឌីជីថល',
    cityEn: 'Phnom Penh',
    cityKm: 'ភ្នំពេញ',
  },
];

interface CambodiaPartnerSliderProps {
  language?: Language;
}

export const CambodiaPartnerSlider: React.FC<CambodiaPartnerSliderProps> = ({
  language = 'en',
}) => {
  const renderCard = (partner: CambodiaPartner, keyPrefix: string) => (
    <div
      key={`${keyPrefix}-${partner.slug}`}
      role={keyPrefix === 'primary' ? 'listitem' : undefined}
      className="w-[240px] sm:w-[260px] shrink-0 rounded-2xl bg-white border border-slate-200/80 overflow-hidden shadow-2xs hover:shadow-lg hover:shadow-blue-950/[0.05] hover:border-blue-300/90 hover:-translate-y-1 transition-all duration-200 group"
    >
      <div className="h-16 px-4 py-2.5 flex items-center justify-center bg-white overflow-hidden">
        {partner.isSquareMark ? (
          <div className="w-full h-full flex items-center justify-center gap-3 group-hover:scale-[1.03] transition-transform duration-200">
            <div className="h-11 w-11 shrink-0 rounded-xl overflow-hidden flex items-center justify-center">
              <Image
                unoptimized
                loading="eager"
                src={partner.logo}
                alt={partner.name}
                width={44}
                height={44}
                className="w-full h-full object-contain"
              />
            </div>
            <span className="text-[0.95rem] font-extrabold text-slate-900 tracking-tight truncate">
              {partner.name}
            </span>
          </div>
        ) : (
          <Image
            unoptimized
            loading="eager"
            src={partner.logo}
            alt={partner.name}
            width={220}
            height={48}
            className="w-full h-full object-contain opacity-95 group-hover:opacity-100 group-hover:scale-[1.03] transition-all duration-200"
          />
        )}
      </div>
      <div className="px-4 py-2.5 bg-slate-50/75 border-t border-slate-100 flex items-center justify-between gap-2.5">
        <span className="text-[0.72rem] font-medium text-slate-600 truncate">
          {language === 'km' ? partner.sectorKm : partner.sectorEn}
        </span>
        <span className="shrink-0 px-2 py-0.5 rounded-full bg-blue-50/90 text-blue-700 text-[0.68rem] font-bold">
          {language === 'km' ? partner.cityKm : partner.cityEn}
        </span>
      </div>
    </div>
  );

  return (
    <div className="pt-10 border-t border-slate-200/80 space-y-6">
      {/* Slider Header */}
      <div className="space-y-1.5">
        <div className="inline-flex items-center space-x-1.5 px-3 py-1 rounded-full bg-blue-50/90 text-blue-700 border border-blue-200/80 text-xs font-bold">
          <Building2 className="w-3.5 h-3.5 text-blue-600" />
          <span>
            {language === 'km'
              ? 'ក្រុមហ៊ុនដៃគូសហការនៅកម្ពុជា'
              : 'Collaborating Companies in Cambodia'}
          </span>
        </div>
        <p className="text-xs sm:text-sm text-slate-600 font-medium">
          {language === 'km'
            ? 'ធនាគារ ក្រុមហ៊ុនទូរគមនាគមន៍ និងស្ថាប័នបច្ចេកវិទ្យាឈានមុខដែលជ្រើសរើសនិស្សិត និងបុគ្គលិកនៅកម្ពុជា'
            : 'Leading Cambodian banks, telecom leaders, tech studios, and national institutions hiring local graduates.'}
        </p>
      </div>

      {/* Seamless Marquee Container */}
      <div className="partner-marquee-container relative overflow-hidden py-2">
        {/* Left & Right Soft Edge Fade Masks */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-0 w-12 sm:w-24 bg-gradient-to-r from-white via-white/90 to-transparent z-10"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 right-0 w-12 sm:w-24 bg-gradient-to-l from-white via-white/90 to-transparent z-10"
        />

        <div className="flex w-max partner-marquee-track">
          <div role="list" className="flex shrink-0 items-center gap-4 pr-4">
            {CAMBODIA_PARTNERS.map((partner) => renderCard(partner, 'primary'))}
          </div>
          <div aria-hidden="true" className="flex shrink-0 items-center gap-4 pr-4">
            {CAMBODIA_PARTNERS.map((partner) => renderCard(partner, 'duplicate'))}
          </div>
        </div>
      </div>
    </div>
  );
};
