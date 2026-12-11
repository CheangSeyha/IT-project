'use client';

import React, { useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { inputClasses } from '@/components/ui';
import { useLanguage } from '@/lib/i18n';

export function PasswordInput(props: Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type'>) {
  const [shown, setShown] = useState(false);
  const { t } = useLanguage();
  return (
    <div className="relative">
      <input {...props} type={shown ? 'text' : 'password'} className={`${inputClasses} pr-10`} />
      <button
        type="button"
        onClick={() => setShown(s => !s)}
        aria-label={shown ? t('Hide password', 'លាក់ពាក្យសម្ងាត់') : t('Show password', 'បង្ហាញពាក្យសម្ងាត់')}
        className="absolute right-1.5 top-1/2 -translate-y-1/2 p-1.5 rounded-md text-muted hover:text-ink"
      >
        {shown ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
      </button>
    </div>
  );
}
