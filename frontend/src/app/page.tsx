'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Briefcase, GraduationCap, BookOpen, Sparkles, School } from 'lucide-react';
import type { Opportunity, OpportunityCategory, User } from '@/types';
import { useLanguage, categoryLabel } from '@/lib/i18n';
import { CATEGORIES, catalogueHref } from '@/lib/catalogue';
import { fetchCategoryCounts, fetchOpportunities, getStoredUser } from '@/services/api';
import { Navbar } from '@/components/Navbar';
import { HeroSection } from '@/components/HeroSection';
import { FaqSection } from '@/components/FaqSection';
import { Footer } from '@/components/Footer';
import { buttonClasses } from '@/components/ui';

const CATEGORY_COPY: Record<OpportunityCategory, { icon: React.ComponentType<{ className?: string }>; en: string; km: string }> = {
  job: { icon: Briefcase, en: 'Full-time and part-time roles', km: 'ការងារពេញម៉ោង និងក្រៅម៉ោង' },
  internship: { icon: Sparkles, en: 'Paid and unpaid placements', km: 'កម្មសិក្សាមានប្រាក់ឈ្នួល និងគ្មាន' },
  scholarship: { icon: GraduationCap, en: 'Study in Cambodia or abroad', km: 'សិក្សានៅកម្ពុជា ឬបរទេស' },
  upskilling: { icon: BookOpen, en: 'Courses, bootcamps, seminars', km: 'វគ្គសិក្សា bootcamp សិក្ខាសាលា' },
  school_work: { icon: School, en: 'Projects and roles from your faculty', km: 'គម្រោង និងតួនាទីពីមហាវិទ្យាល័យ' },
};

const STEPS = [
  {
    en: ['Search and filter', 'Pick a category, Cambodia or overseas, your field and level. Share the link with friends: the filters come with it.'],
    km: ['ស្វែងរក និងតម្រង', 'ជ្រើសប្រភេទ កម្ពុជា ឬបរទេស ជំនាញ និងកម្រិត។ ចែករំលែកតំណជាមួយមិត្តភក្តិ តម្រងនឹងទៅជាមួយ។'],
  },
  {
    en: ['Save and track', 'Save what interests you. My applications keeps every listing and its deadline in one board.'],
    km: ['រក្សាទុក និងតាមដាន', 'រក្សាទុកអ្វីដែលអ្នកចាប់អារម្មណ៍។ “ពាក្យសុំរបស់ខ្ញុំ” រក្សាឱកាស និងថ្ងៃផុតកំណត់ទាំងអស់នៅកន្លែងតែមួយ។'],
  },
  {
    en: ['Apply in time', 'See how well you match, then apply on the original site before the stub turns red.'],
    km: ['ដាក់ពាក្យទាន់ពេល', 'មើលថាអ្នកត្រូវគ្នាប៉ុណ្ណា រួចដាក់ពាក្យនៅគេហទំព័រដើម មុនពេលស្លាកប្រែជាពណ៌ក្រហម។'],
  },
];

export default function LandingPage() {
  const router = useRouter();
  const { language, toggleLanguage, t } = useLanguage();
  const [user, setUser] = useState<User | null>(null);
  const [closingSoon, setClosingSoon] = useState<Opportunity[] | null>(null);
  const [counts, setCounts] = useState<Record<string, number>>({});

  useEffect(() => {
    // Old links (/?view=tracker, /?category=job) still work.
    const params = new URLSearchParams(window.location.search);
    const view = params.get('view');
    if (view === 'tracker') return router.replace('/applications');
    if (view === 'curation') return router.replace('/curated');
    const category = params.get('category') as OpportunityCategory | null;
    if (category && CATEGORIES.includes(category)) return router.replace(catalogueHref({ category }));

    setUser(getStoredUser());
    fetchCategoryCounts().then(setCounts);
    fetchOpportunities({ closingSoonOnly: true }, { page: 1, pageSize: 12 })
      .then(page =>
        setClosingSoon(
          [...page.items].sort((a, b) => new Date(a.deadline ?? 0).getTime() - new Date(b.deadline ?? 0).getTime()).slice(0, 3)
        )
      )
      .catch(() => setClosingSoon([]));
  }, [router]);

  return (
    <div lang={language} className="min-h-screen flex flex-col bg-paper text-ink">
      <Navbar />

      <main className="flex-1">
        <HeroSection language={language} closingSoon={closingSoon} signedIn={!!user} />

        {/* Categories */}
        <section className="py-16">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <h2 className="text-2xl sm:text-3xl font-bold">{t('What are you looking for?', 'តើអ្នកកំពុងស្វែងរកអ្វី?')}</h2>
            <ul className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
              {CATEGORIES.map(cat => {
                const { icon: Icon, en, km } = CATEGORY_COPY[cat];
                return (
                  <li key={cat}>
                    <Link
                      href={catalogueHref({ category: cat })}
                      className="group h-full flex flex-col gap-3 p-5 rounded-2xl bg-surface border border-line hover:border-primary-400 transition-colors"
                    >
                      <Icon className="w-6 h-6 text-primary-600" aria-hidden />
                      <span>
                        <span className="block font-display text-lg font-semibold text-ink group-hover:text-primary-700">
                          {categoryLabel(cat, language)}
                        </span>
                        <span className="block text-sm text-muted mt-0.5">{t(en, km)}</span>
                      </span>
                      <span className="mt-auto text-sm text-muted tabular-nums">
                        {counts[cat] !== undefined ? t(`${counts[cat]} open`, `${counts[cat]} កំពុងបើក`) : ' '}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        </section>

        {/* How it works: a real sequence, so the steps are numbered */}
        <section className="py-16 bg-surface border-y border-line">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <h2 className="text-2xl sm:text-3xl font-bold">{t('How it works', 'របៀបប្រើប្រាស់')}</h2>
            <ol className="mt-8 grid gap-8 md:grid-cols-3">
              {STEPS.map((step, i) => {
                const [title, body] = language === 'km' ? step.km : step.en;
                return (
                  <li key={title} className="flex gap-4">
                    <span className="font-display text-4xl font-bold text-accent-600 leading-none tabular-nums" aria-hidden>
                      {i + 1}
                    </span>
                    <div>
                      <h3 className="text-lg font-semibold">{title}</h3>
                      <p className="mt-1 text-muted">{body}</p>
                    </div>
                  </li>
                );
              })}
            </ol>
          </div>
        </section>

        {/* For people who post */}
        <section className="py-16">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="rounded-3xl bg-primary-800 text-white p-8 sm:p-12 grid gap-8 lg:grid-cols-[1.4fr_1fr] items-center">
              <div>
                <h2 className="text-2xl sm:text-3xl font-bold text-white">
                  {t('Teachers and career staff: reach your students here', 'គ្រូ និងបុគ្គលិកអាជីព៖ ផ្សព្វផ្សាយដល់សិស្សរបស់អ្នកនៅទីនេះ')}
                </h2>
                <p className="mt-3 text-primary-100 max-w-xl">
                  {t(
                    'Post school projects, internships and scholarships, keep curated lists for your classes, and see how students engage. An admin approves teacher and staff accounts.',
                    'ប្រកាសគម្រោងសាលា កម្មសិក្សា និងអាហារូបករណ៍ រៀបចំបញ្ជីណែនាំសម្រាប់ថ្នាក់ និងមើលការចូលរួមរបស់សិស្ស។ អ្នកគ្រប់គ្រងនឹងអនុម័តគណនីគ្រូ និងបុគ្គលិក។'
                  )}
                </p>
              </div>
              <div className="flex flex-wrap gap-3 lg:justify-end">
                <Link href="/login?mode=register&role=teacher" className={buttonClasses('accent', 'lg')}>
                  {t('Join as a teacher', 'ចុះឈ្មោះជាគ្រូ')}
                </Link>
                <Link
                  href="/login?mode=register&role=staff"
                  className={buttonClasses('secondary', 'lg', 'bg-transparent text-white border-white/40 hover:bg-white/10 hover:border-white')}
                >
                  {t('Join as career staff', 'ចុះឈ្មោះជាបុគ្គលិកអាជីព')}
                </Link>
              </div>
            </div>
          </div>
        </section>

        <FaqSection language={language} />
      </main>

      <Footer language={language} onLanguageToggle={toggleLanguage} />
    </div>
  );
}
