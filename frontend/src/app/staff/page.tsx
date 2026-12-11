'use client';

import React, { Suspense } from 'react';
import { BarChart3 } from 'lucide-react';
import { useLanguage } from '@/lib/i18n';
import { RoleGuard } from '@/components/RoleGuard';
import { PostingsWorkspace } from '@/components/PostingsWorkspace';
import { StaffAnalyticsView } from '@/components/StaffAnalyticsView';

function StaffWorkspace() {
  const { t } = useLanguage();
  return (
    <PostingsWorkspace
      role="staff"
      title={t('My postings', 'ការបង្ហោះរបស់ខ្ញុំ')}
      description={t(
        'Post verified jobs, internships and scholarships, and see what students look for.',
        'បង្ហោះការងារ កម្មសិក្សា និងអាហារូបករណ៍ដែលបានផ្ទៀងផ្ទាត់ ហើយមើលថាសិស្សកំពុងស្វែងរកអ្វី។'
      )}
      extraTab={{ id: 'analytics', label: t('Analytics', 'ការវិភាគ'), icon: BarChart3, render: () => <StaffAnalyticsView /> }}
    />
  );
}

export default function StaffPage() {
  return (
    <RoleGuard allow={['staff', 'admin']}>
      <Suspense fallback={null}>
        <StaffWorkspace />
      </Suspense>
    </RoleGuard>
  );
}
