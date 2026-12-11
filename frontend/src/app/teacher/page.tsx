'use client';

import React, { Suspense, useEffect, useState } from 'react';
import { ListChecks } from 'lucide-react';
import type { Opportunity } from '@/types';
import { useLanguage } from '@/lib/i18n';
import { fetchAllOpportunities } from '@/services/api';
import { useOpportunityActions } from '@/hooks/useOpportunityActions';
import { RoleGuard } from '@/components/RoleGuard';
import { PostingsWorkspace } from '@/components/PostingsWorkspace';
import { TeacherCurationView } from '@/components/TeacherCurationView';

/** Curated lists tab: only loads the catalogue when the tab is opened. */
function TeacherLists() {
  const actions = useOpportunityActions();
  const [opportunities, setOpportunities] = useState<Opportunity[]>([]);
  useEffect(() => {
    fetchAllOpportunities()
      .then(page => setOpportunities(page.items))
      .catch(() => {});
  }, []);
  return (
    <>
      <TeacherCurationView opportunities={opportunities} onSelect={actions.openDetails} canCreate />
      {actions.modals}
    </>
  );
}

function TeacherWorkspace() {
  const { t } = useLanguage();
  return (
    <PostingsWorkspace
      role="teacher"
      title={t('My postings', 'ការបង្ហោះរបស់ខ្ញុំ')}
      description={t(
        'Post school work, research roles and seminars for your students, and bundle listings into lists for a class.',
        'បង្ហោះកិច្ចការសាលា តួនាទីស្រាវជ្រាវ និងសិក្ខាសាលាសម្រាប់សិស្សរបស់អ្នក ហើយចងក្រងជាបញ្ជីសម្រាប់ថ្នាក់។'
      )}
      extraTab={{ id: 'lists', label: t('Curated lists', 'បញ្ជីណែនាំ'), icon: ListChecks, render: () => <TeacherLists /> }}
    />
  );
}

export default function TeacherPage() {
  return (
    <RoleGuard allow={['teacher', 'admin']}>
      <Suspense fallback={null}>
        <TeacherWorkspace />
      </Suspense>
    </RoleGuard>
  );
}
