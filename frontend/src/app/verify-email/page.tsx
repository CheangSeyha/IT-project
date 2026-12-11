'use client';

import React, { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { toast } from 'sonner';
import { MailCheck, Loader2, RotateCw } from 'lucide-react';
import {
  RateLimitError,
  getStoredUser,
  resendVerificationCode,
  safeNextPath,
  verifyEmail,
} from '@/services/api';
import { useLanguage } from '@/lib/i18n';

function VerifyEmailContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = safeNextPath(searchParams.get('next'), '/opportunities');
  const notSent = searchParams.get('sent') === '0';
  const { t } = useLanguage();

  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [wait, setWait] = useState(0); // seconds until "Resend" works again

  useEffect(() => {
    const user = getStoredUser();
    if (!user) {
      router.replace(`/login?next=${encodeURIComponent('/verify-email')}`);
      return;
    }
    if (user.email_verified !== false) {
      router.replace(nextPath);
      return;
    }
    setEmail(user.email);
    // A code was just sent at sign-up, so start with the cooldown (unless sending failed).
    if (!notSent) setWait(60);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (wait <= 0) return;
    const timer = setTimeout(() => setWait(w => w - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await verifyEmail(code);
      toast.success(t('Email verified', 'បានបញ្ជាក់អ៊ីមែល'), {
        description: t('Bookmarks, tracking, CV upload and match scores are now open.', 'ឥឡូវអ្នកអាចប្រើការចំណាំ ការតាមដាន CV និងពិន្ទុផ្គូផ្គងបាន។'),
      });
      router.push(nextPath);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('Could not verify the code', 'មិនអាចបញ្ជាក់លេខកូដបានទេ'));
    } finally {
      setBusy(false);
    }
  };

  const handleResend = async () => {
    setError(null);
    setBusy(true);
    try {
      const res = await resendVerificationCode();
      if (res.already_verified) {
        router.push(nextPath);
        return;
      }
      setCode('');
      setWait(60);
      toast.success(t('A new code is on its way', 'លេខកូដថ្មីកំពុងផ្ញើ'));
    } catch (err) {
      if (err instanceof RateLimitError) setWait(err.retryAfter);
      setError(err instanceof Error ? err.message : t('Could not send a new code', 'មិនអាចផ្ញើលេខកូដថ្មីបានទេ'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="min-h-screen bg-paper flex items-center justify-center px-4">
      <div className="w-full max-w-md bg-surface rounded-3xl border border-line p-8 space-y-6">
        <div className="space-y-2 text-center">
          <MailCheck className="w-10 h-10 text-primary-600 mx-auto" aria-hidden />
          <h1 className="text-2xl font-bold text-ink">{t('Verify your email', 'បញ្ជាក់អ៊ីមែលរបស់អ្នក')}</h1>
          <p className="text-sm text-muted">
            {notSent
              ? t('We could not send the code. Press "Send a new code".', 'យើងមិនអាចផ្ញើលេខកូដបានទេ។ សូមចុច "ផ្ញើលេខកូដថ្មី"។')
              : t(`We sent a 6-digit code to ${email}. It works for 15 minutes.`, `យើងបានផ្ញើលេខកូដ ៦ ខ្ទង់ទៅ ${email}។ វាមានសុពលភាព ១៥ នាទី។`)}
          </p>
        </div>

        <form onSubmit={handleVerify} className="space-y-3">
          <label htmlFor="code" className="block text-sm font-medium text-ink">
            {t('Verification code', 'លេខកូដបញ្ជាក់')}
          </label>
          <input
            id="code"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            value={code}
            onChange={e => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
            placeholder="123456"
            className="w-full text-center tracking-[0.5em] text-2xl font-bold bg-surface border border-neutral-300 rounded-lg px-3 py-3 focus:outline-none focus:border-primary-600 focus:ring-2 focus:ring-primary-600/20"
          />
          {error && (
            <p role="alert" className="rounded-lg bg-danger-50 border border-danger-200 px-3 py-2 text-sm text-danger-700">
              {error}
            </p>
          )}
          <button
            type="submit"
            disabled={busy || code.length !== 6}
            className="w-full h-12 bg-primary-600 hover:bg-primary-700 text-white rounded-lg text-base font-semibold flex items-center justify-center gap-2 disabled:opacity-50"
          >
            {busy && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>{t('Verify', 'បញ្ជាក់')}</span>
          </button>
        </form>

        <div className="flex items-center justify-between text-sm">
          <button
            type="button"
            onClick={handleResend}
            disabled={busy || wait > 0}
            className="flex items-center gap-1 font-semibold text-primary-700 disabled:text-muted"
          >
            <RotateCw className="w-3.5 h-3.5" />
            <span>
              {wait > 0
                ? t(`Send a new code in ${wait}s`, `ផ្ញើលេខកូដថ្មីក្នុង ${wait} វិនាទី`)
                : t('Send a new code', 'ផ្ញើលេខកូដថ្មី')}
            </span>
          </button>
          <button type="button" onClick={() => router.push('/opportunities')} className="text-muted hover:text-ink">
            {t('Browse first', 'រុករកមុនសិន')}
          </button>
        </div>
      </div>
    </main>
  );
}

export default function VerifyEmailPage() {
  return (
    <Suspense fallback={null}>
      <VerifyEmailContent />
    </Suspense>
  );
}
