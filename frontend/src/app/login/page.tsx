'use client';

import React, { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { safeNextPath } from '@/services/api';
import { useLanguage } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import { SignInForm } from '@/components/auth/SignInForm';
import { RegisterForm } from '@/components/auth/RegisterForm';
import type { SignupRole } from '@/components/auth/RolePicker';

const SIGNUP_ROLES: SignupRole[] = ['student', 'teacher', 'staff', 'public'];

function AuthPage() {
  const searchParams = useSearchParams();
  const { language, toggleLanguage, t } = useLanguage();
  // Where to go after signing in, e.g. /login?next=/staff from a guarded page.
  const rawNext = searchParams.get('redirect') || searchParams.get('next');
  const nextPath = rawNext ? safeNextPath(rawNext, '') || null : null;
  const roleParam = searchParams.get('role') as SignupRole | null;
  const initialRole = roleParam && SIGNUP_ROLES.includes(roleParam) ? roleParam : 'student';

  const [mode, setMode] = useState<'signin' | 'register'>('signin');
  useEffect(() => {
    if (searchParams.get('mode') === 'register') setMode('register');
  }, [searchParams]);

  return (
    <div lang={language} className="min-h-screen grid lg:grid-cols-[1fr_minmax(0,34rem)] bg-paper text-ink">
      {/* Brand panel (desktop) */}
      <aside className="hidden lg:flex flex-col justify-between bg-primary-800 text-white p-12">
        <Link href="/" className="flex items-center gap-2 w-fit">
          <span aria-hidden className="w-8 h-8 rounded-lg bg-primary-600 flex items-center justify-center">
            <span className="w-3 h-4 rounded-sm bg-accent-500" />
          </span>
          <span className="font-display font-bold text-lg">OpportunityHub</span>
        </Link>
        <div className="max-w-md">
          <h2 className="text-3xl font-bold text-white">
            {t('One account for every deadline.', 'គណនីតែមួយ សម្រាប់គ្រប់ថ្ងៃផុតកំណត់។')}
          </h2>
          <ul className="mt-6 space-y-3 text-primary-100">
            <li>{t('Save listings and track each application from saved to offered.', 'រក្សាទុកឱកាស និងតាមដានពាក្យសុំនីមួយៗ ពីរក្សាទុក ដល់ទទួលបានការផ្តល់ជូន។')}</li>
            <li>{t('See how well each listing matches your skills and studies.', 'មើលថាឱកាសនីមួយៗត្រូវនឹងជំនាញ និងការសិក្សារបស់អ្នកប៉ុណ្ណា។')}</li>
            <li>{t('Teachers and career staff post opportunities for their students.', 'គ្រូ និងបុគ្គលិកអាជីពប្រកាសឱកាសសម្រាប់សិស្សរបស់ពួកគេ។')}</li>
          </ul>
        </div>
        <p className="text-sm text-primary-200">{t('Free for students.', 'ឥតគិតថ្លៃសម្រាប់សិស្ស។')}</p>
      </aside>

      <main className="flex flex-col bg-surface lg:border-l border-line">
        <div className="flex items-center justify-between h-16 px-5 sm:px-8 border-b border-line lg:border-0">
          <Link href="/" className="lg:hidden font-display font-bold text-lg">OpportunityHub</Link>
          <Link href="/opportunities" className="hidden lg:inline text-sm font-medium text-muted hover:text-ink">
            {t('Browse without signing in', 'មើលដោយមិនចូលគណនី')}
          </Link>
          <button
            type="button"
            onClick={toggleLanguage}
            className="h-9 px-2.5 rounded-lg text-sm font-medium text-neutral-700 hover:bg-neutral-100"
            aria-label={t('Switch to Khmer', 'ប្តូរទៅភាសាអង់គ្លេស')}
          >
            {language === 'en' ? 'ខ្មែរ' : 'EN'}
          </button>
        </div>

        <div className="flex-1 px-5 sm:px-8 py-8 sm:py-12">
          <div className="max-w-md mx-auto">
            <h1 className="text-2xl sm:text-3xl font-bold">
              {mode === 'signin' ? t('Sign in', 'ចូលគណនី') : t('Create your account', 'បង្កើតគណនីរបស់អ្នក')}
            </h1>
            <p className="mt-1 text-muted">
              {mode === 'signin'
                ? t('Welcome back. Pick up where you left off.', 'សូមស្វាគមន៍មកវិញ។ បន្តពីកន្លែងដែលអ្នកបានឈប់។')
                : t('It takes a minute. You can browse first if you prefer.', 'ចំណាយពេលតែមួយនាទី។ អ្នកអាចមើលមុនសិនក៏បាន។')}
            </p>

            <div role="tablist" aria-label={t('Sign in or create account', 'ចូល ឬបង្កើតគណនី')} className="mt-6 mb-6 grid grid-cols-2 p-1 rounded-lg bg-neutral-100">
              {(['signin', 'register'] as const).map(m => (
                <button
                  key={m}
                  type="button"
                  role="tab"
                  aria-selected={mode === m}
                  onClick={() => setMode(m)}
                  className={cn(
                    'h-9 rounded-md text-sm font-medium transition-colors',
                    mode === m ? 'bg-surface text-ink shadow-sm' : 'text-muted hover:text-ink'
                  )}
                >
                  {m === 'signin' ? t('Sign in', 'ចូលគណនី') : t('Create account', 'បង្កើតគណនី')}
                </button>
              ))}
            </div>

            {mode === 'signin' ? (
              <SignInForm nextPath={nextPath} onSwitch={() => setMode('register')} />
            ) : (
              <RegisterForm initialRole={initialRole} nextPath={nextPath} onSwitch={() => setMode('signin')} />
            )}
          </div>
        </div>
      </main>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-paper" />}>
      <AuthPage />
    </Suspense>
  );
}
