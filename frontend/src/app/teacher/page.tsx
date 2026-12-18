'use client';

import React, { Suspense } from 'react';
import { useLanguage } from '@/lib/i18n';
import { RoleGuard } from '@/components/RoleGuard';
import { PostingsWorkspace } from '@/components/PostingsWorkspace';

function TeacherWorkspace() {
  const { t } = useLanguage();
  return (
    <PostingsWorkspace
      role="teacher"
      title={t('My postings', 'ការបង្ហោះរបស់ខ្ញុំ')}
      description={t(
        'Post school work, research roles and seminars for your students.',
        'បង្ហោះកិច្ចការសាលា តួនាទីស្រាវជ្រាវ និងសិក្ខាសាលាសម្រាប់សិស្សរបស់អ្នក។'
      )}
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
