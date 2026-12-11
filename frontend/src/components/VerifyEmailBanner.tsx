'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { MailWarning } from 'lucide-react';
import { getStoredUser, needsEmailVerification } from '@/services/api';
import { useLanguage } from '@/lib/i18n';

const HIDDEN_ON = ['/verify-email', '/login', '/signin'];

/** A thin bar on every page while the signed-in user's email is not verified (browse only). */
export function VerifyEmailBanner() {
  const pathname = usePathname();
  const { t } = useLanguage();
  const [show, setShow] = useState(false);

  useEffect(() => {
    setShow(needsEmailVerification(getStoredUser()) && !HIDDEN_ON.includes(pathname ?? ''));
  }, [pathname]);

  if (!show) return null;
  return (
    <div role="status" className="bg-accent-50 border-b border-accent-200 text-accent-900 text-sm">
      <div className="max-w-7xl mx-auto px-4 py-2 flex items-center justify-center gap-2 text-center">
        <MailWarning className="w-4 h-4 shrink-0" />
        <span>
          {t('Verify your email to bookmark, track applications, upload a CV and see match scores.',
            'សូមបញ្ជាក់អ៊ីមែល ដើម្បីចំណាំ តាមដានពាក្យសុំ ផ្ទុក CV និងមើលពិន្ទុផ្គូផ្គង។')}
        </span>
        <Link href="/verify-email" className="font-bold underline">
          {t('Verify now', 'បញ្ជាក់ឥឡូវ')}
        </Link>
      </div>
    </div>
  );
}
