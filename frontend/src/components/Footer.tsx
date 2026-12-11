import React from 'react';
import Link from 'next/link';
import { Language } from '@/types';
import { categoryLabel } from '@/lib/i18n';
import { CATEGORIES, catalogueHref } from '@/lib/catalogue';

interface FooterProps {
  language?: Language;
  onLanguageToggle?: () => void;
}

export const Footer: React.FC<FooterProps> = ({ language = 'en', onLanguageToggle }) => {
  const km = language === 'km';
  const t = (en: string, kh: string) => (km ? kh : en);

  return (
    <footer className="bg-neutral-900 text-neutral-300 text-sm">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 grid gap-10 sm:grid-cols-2 lg:grid-cols-[1.5fr_1fr_1fr]">
        <div>
          <div className="flex items-center gap-2">
            <span aria-hidden className="w-7 h-7 rounded-lg bg-primary-600 flex items-center justify-center">
              <span className="w-2.5 h-3.5 rounded-sm bg-accent-500" />
            </span>
            <span className="font-display font-bold text-lg text-white">OpportunityHub</span>
          </div>
          <p className="mt-3 max-w-sm text-neutral-300">
            {t(
              'Jobs, internships, scholarships and courses for students in Cambodia, in English and Khmer.',
              'ការងារ កម្មសិក្សា អាហារូបករណ៍ និងវគ្គសិក្សា សម្រាប់សិស្សនៅកម្ពុជា ជាភាសាអង់គ្លេស និងខ្មែរ។'
            )}
          </p>
          <p className="mt-4 text-neutral-400">{t('Year 5 IT Project Management project', 'គម្រោងការគ្រប់គ្រងគម្រោង IT ឆ្នាំទី៥')}</p>
        </div>

        <nav aria-label={t('Categories', 'ប្រភេទ')}>
          <h2 className="font-display text-base font-semibold text-white">{t('Browse', 'ស្វែងរក')}</h2>
          <ul className="mt-3 space-y-2">
            {CATEGORIES.map(cat => (
              <li key={cat}>
                <Link href={catalogueHref({ category: cat })} className="hover:text-white">
                  {categoryLabel(cat, language)}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <nav aria-label={t('Your account', 'គណនីរបស់អ្នក')}>
          <h2 className="font-display text-base font-semibold text-white">{t('Your account', 'គណនីរបស់អ្នក')}</h2>
          <ul className="mt-3 space-y-2">
            <li><Link href="/applications" className="hover:text-white">{t('My applications', 'ពាក្យសុំរបស់ខ្ញុំ')}</Link></li>
            <li><Link href="/curated" className="hover:text-white">{t('Curated lists', 'បញ្ជីណែនាំ')}</Link></li>
            <li><Link href="/profile" className="hover:text-white">{t('Your profile', 'ប្រវត្តិរូបរបស់អ្នក')}</Link></li>
            <li><Link href="/login?mode=register&role=teacher" className="hover:text-white">{t('Join as a teacher or career staff', 'ចុះឈ្មោះជាគ្រូ ឬបុគ្គលិកអាជីព')}</Link></li>
          </ul>
        </nav>
      </div>

      <div className="border-t border-white/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 flex flex-wrap items-center justify-between gap-3 text-neutral-400">
          <p>© 2026 OpportunityHub</p>
          {onLanguageToggle && (
            <button type="button" onClick={onLanguageToggle} className="hover:text-white">
              {km ? 'English' : 'ភាសាខ្មែរ'}
            </button>
          )}
        </div>
      </div>
    </footer>
  );
};
