'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { loginUser, registerUser } from '@/services/api';
import { useLanguage } from '@/lib/i18n';
import { EDUCATION_LEVELS, FIELD_SUGGESTIONS } from '@/lib/profileOptions';
import { Button, Field, inputClasses } from '@/components/ui';
import { PasswordInput } from './PasswordInput';
import { RolePicker, SignupRole } from './RolePicker';
import { roleHome } from './destinations';

export function RegisterForm({
  initialRole = 'student',
  nextPath,
  onSwitch,
}: {
  initialRole?: SignupRole;
  nextPath: string | null;
  onSwitch: () => void;
}) {
  const router = useRouter();
  const { t, language } = useLanguage();
  const [role, setRole] = useState<SignupRole>(initialRole);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [field, setField] = useState('');
  const [education, setEducation] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const isLearner = role === 'student' || role === 'public';

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!fullName.trim() || !email.trim() || !password) {
      setError(t('Fill in your name, email and password.', 'សូមបំពេញឈ្មោះ អ៊ីមែល និងពាក្យសម្ងាត់។'));
      return;
    }
    // Same rule as the backend (PASSWORD_MIN_LENGTH in schemas/user.py).
    if (password.length < 8) {
      setError(t('Use at least 8 characters for the password.', 'ពាក្យសម្ងាត់ត្រូវមានយ៉ាងតិច ៨ តួអក្សរ។'));
      return;
    }
    setLoading(true);
    try {
      const user = await registerUser({
        full_name: fullName.trim(),
        email: email.trim(),
        password,
        role,
        field_of_study: field.trim() || undefined,
        education_level: isLearner ? education || undefined : undefined,
      });
      await loginUser(email.trim(), password);
      toast.success(t('Account created', 'បានបង្កើតគណនី'), {
        description: t('We emailed you a 6-digit code.', 'យើងបានផ្ញើលេខកូដ ៦ ខ្ទង់ទៅអ៊ីមែលរបស់អ្នក។'),
      });
      // Students set up their profile next, so match scores work from the first visit.
      const next = nextPath || (user.role === 'student' || user.role === 'public' ? '/onboarding' : roleHome(user));
      router.push(`/verify-email?next=${encodeURIComponent(next)}${user.verification_sent ? '' : '&sent=0'}`);
    } catch (err) {
      setError(
        err instanceof Error && err.message
          ? err.message
          : t('Sign-up failed. Check your details and try again.', 'ការចុះឈ្មោះមិនបានសម្រេច។ សូមពិនិត្យព័ត៌មាន ហើយព្យាយាមម្តងទៀត។')
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <RolePicker value={role} onChange={setRole} />

      <Field label={t('Full name', 'ឈ្មោះពេញ')} htmlFor="reg-name">
        <input
          id="reg-name"
          autoComplete="name"
          value={fullName}
          onChange={e => setFullName(e.target.value)}
          placeholder={t('e.g. Sothea Meng', 'ឧ. Sothea Meng')}
          className={inputClasses}
        />
      </Field>
      <Field label={t('Email', 'អ៊ីមែល')} htmlFor="reg-email" hint={t('We send a 6-digit code to check it.', 'យើងនឹងផ្ញើលេខកូដ ៦ ខ្ទង់ដើម្បីផ្ទៀងផ្ទាត់។')}>
        <input
          id="reg-email"
          type="email"
          autoComplete="email"
          value={email}
          onChange={e => setEmail(e.target.value)}
          placeholder="name@institution.edu.kh"
          className={inputClasses}
        />
      </Field>
      <Field label={t('Password', 'ពាក្យសម្ងាត់')} htmlFor="reg-password" hint={t('At least 8 characters.', 'យ៉ាងតិច ៨ តួអក្សរ។')}>
        <PasswordInput id="reg-password" autoComplete="new-password" value={password} onChange={e => setPassword(e.target.value)} />
      </Field>

      <div className="grid sm:grid-cols-2 gap-4">
        <Field
          label={isLearner ? t('Field of study', 'ជំនាញសិក្សា') : t('Department or faculty', 'ដេប៉ាតឺម៉ង់ ឬមហាវិទ្យាល័យ')}
          htmlFor="reg-field"
          hint={t('Optional', 'មិនចាំបាច់')}
        >
          <input
            id="reg-field"
            list="field-suggestions"
            value={field}
            onChange={e => setField(e.target.value)}
            placeholder={isLearner ? t('e.g. Computer Science', 'ឧ. វិទ្យាសាស្ត្រកុំព្យូទ័រ') : t('e.g. Faculty of Engineering', 'ឧ. មហាវិទ្យាល័យវិស្វកម្ម')}
            className={inputClasses}
          />
          <datalist id="field-suggestions">
            {FIELD_SUGGESTIONS.map(f => (
              <option key={f} value={f} />
            ))}
          </datalist>
        </Field>
        {isLearner && (
          <Field label={t('Education level', 'កម្រិតសិក្សា')} htmlFor="reg-edu" hint={t('Optional', 'មិនចាំបាច់')}>
            <select id="reg-edu" value={education} onChange={e => setEducation(e.target.value)} className={inputClasses}>
              <option value="">{t('Choose…', 'ជ្រើសរើស…')}</option>
              {EDUCATION_LEVELS.map(l => (
                <option key={l.value} value={l.value}>
                  {language === 'km' ? l.km : l.en}
                </option>
              ))}
            </select>
          </Field>
        )}
      </div>

      {error && (
        <p role="alert" className="text-sm text-danger-700 bg-danger-50 border border-danger-200 rounded-lg px-3 py-2">
          {error}
        </p>
      )}
      <Button type="submit" size="lg" className="w-full" disabled={loading}>
        {loading ? t('Creating account…', 'កំពុងបង្កើតគណនី…') : t('Create account', 'បង្កើតគណនី')}
      </Button>
      <p className="text-sm text-muted text-center">
        {t('Already have an account?', 'មានគណនីរួចហើយ?')}{' '}
        <button type="button" onClick={onSwitch} className="font-semibold text-primary-700 hover:underline underline-offset-4">
          {t('Sign in', 'ចូលគណនី')}
        </button>
      </p>
    </form>
  );
}
