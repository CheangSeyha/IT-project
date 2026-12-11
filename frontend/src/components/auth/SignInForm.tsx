'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { loginUser } from '@/services/api';
import { useLanguage } from '@/lib/i18n';
import { Button, Field, inputClasses } from '@/components/ui';
import { PasswordInput } from './PasswordInput';
import { roleHome } from './destinations';

export function SignInForm({ nextPath, onSwitch }: { nextPath: string | null; onSwitch: () => void }) {
  const router = useRouter();
  const { t } = useLanguage();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!email.trim() || !password) {
      setError(t('Enter your email and password.', 'សូមបញ្ចូលអ៊ីមែល និងពាក្យសម្ងាត់។'));
      return;
    }
    setLoading(true);
    try {
      const res = await loginUser(email.trim(), password);
      toast.success(t(`Welcome back, ${res.user.full_name}`, `សូមស្វាគមន៍មកវិញ ${res.user.full_name}`));
      const next = nextPath || roleHome(res.user);
      router.push(res.user.email_verified === false ? `/verify-email?next=${encodeURIComponent(next)}` : next);
    } catch {
      setError(t('Invalid email or password', 'អ៊ីមែល ឬពាក្យសម្ងាត់មិនត្រឹមត្រូវទេ'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <Field label={t('Email', 'អ៊ីមែល')} htmlFor="signin-email">
        <input
          id="signin-email"
          type="email"
          autoComplete="email"
          value={email}
          onChange={e => setEmail(e.target.value)}
          placeholder="name@institution.edu.kh"
          className={inputClasses}
        />
      </Field>
      <Field label={t('Password', 'ពាក្យសម្ងាត់')} htmlFor="signin-password">
        <PasswordInput
          id="signin-password"
          autoComplete="current-password"
          value={password}
          onChange={e => setPassword(e.target.value)}
        />
      </Field>
      {error && (
        <p role="alert" className="text-sm text-danger-700 bg-danger-50 border border-danger-200 rounded-lg px-3 py-2">
          {error}
        </p>
      )}
      <Button type="submit" size="lg" className="w-full" disabled={loading}>
        {loading ? t('Signing in…', 'កំពុងចូល…') : t('Sign in', 'ចូលគណនី')}
      </Button>
      <p className="text-sm text-muted text-center">
        {t('New here?', 'ទើបមកដំបូង?')}{' '}
        <button type="button" onClick={onSwitch} className="font-semibold text-primary-700 hover:underline underline-offset-4">
          {t('Create an account', 'បង្កើតគណនី')}
        </button>
      </p>
    </form>
  );
}
