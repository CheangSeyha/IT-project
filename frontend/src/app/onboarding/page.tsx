'use client';

import { RoleGuard } from '@/components/RoleGuard';
import { Onboarding } from '@/components/Onboarding';

export default function OnboardingPage() {
  return (
    <RoleGuard allow={['student', 'public']}>
      <Onboarding />
    </RoleGuard>
  );
}
