'use client';

import React, { useEffect, useState } from 'react';
import type { Opportunity } from '@/types';
import { useLanguage } from '@/lib/i18n';
import { fetchAllOpportunities } from '@/services/api';
import { useOpportunityActions } from '@/hooks/useOpportunityActions';
import { Navbar } from '@/components/Navbar';
import { Footer } from '@/components/Footer';
import { TeacherCurationView } from '@/components/TeacherCurationView';
import { PageHeader } from '@/components/ui';

export default function CuratedPage() {
  const { language, toggleLanguage, t } = useLanguage();
  const actions = useOpportunityActions();
  const [opportunities, setOpportunities] = useState<Opportunity[]>([]);

  useEffect(() => {
    // Lists can point at any listing, so load them all (not just the first catalogue page).
    fetchAllOpportunities()
      .then(page => setOpportunities(page.items))
      .catch(() => {});
  }, []);

  const role = actions.currentUser?.role;
  const canCreate = role === 'teacher' || role === 'staff' || role === 'admin';

  return (
    <div lang={language} className="min-h-screen flex flex-col bg-paper text-ink">
      <Navbar bookmarkCount={actions.pipelineCount} />
      <main className="flex-1 max-w-4xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
        <PageHeader
          title={t('Curated lists', 'បញ្ជីណែនាំ')}
          description={
            canCreate
              ? t('Bundle listings for a class or year group, then share one link.', 'ចងក្រងឱកាសសម្រាប់ថ្នាក់ ឬឆ្នាំសិក្សា រួចចែករំលែកតំណតែមួយ។')
              : t('Listings your teachers and career staff picked for you.', 'ឱកាសដែលគ្រូ និងបុគ្គលិកអាជីពបានជ្រើសរើសសម្រាប់អ្នក។')
          }
        />
        <TeacherCurationView opportunities={opportunities} onSelect={actions.openDetails} canCreate={canCreate} />
      </main>
      {actions.modals}
      <Footer language={language} onLanguageToggle={toggleLanguage} />
    </div>
  );
}
