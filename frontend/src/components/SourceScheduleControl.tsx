'use client';

import React, { useState } from 'react';
import { CalendarClock, Hand } from 'lucide-react';
import type { ScraperSource } from '@/types';
import { useLanguage } from '@/lib/i18n';
import { SCHEDULE_INTERVALS, nextRunText, type ScheduleMode } from '@/lib/schedule';

interface Props {
  source: ScraperSource;
  /** Saves the change; throw to keep the old value (the caller shows the error). */
  onChange: (change: { schedule_mode: ScheduleMode; schedule_interval?: string }) => Promise<void>;
  /** False when the server's scheduler is off: scheduled sources then wait for Retrieve. */
  schedulerOn?: boolean;
}

/** Per-source choice: retrieve automatically every … or only when the admin clicks Retrieve. */
export function SourceScheduleControl({ source, onChange, schedulerOn = true }: Props) {
  const { t, language } = useLanguage();
  const [saving, setSaving] = useState(false);
  const scheduled = source.schedule_mode === 'scheduled';
  // A frequency typed elsewhere ("Every 2 days") still shows as the current choice.
  const intervals = SCHEDULE_INTERVALS.some(i => i.value === source.schedule_interval) || !scheduled
    ? SCHEDULE_INTERVALS
    : [...SCHEDULE_INTERVALS, { value: source.schedule_interval, en: source.schedule_interval, km: source.schedule_interval }];

  const handle = async (value: string) => {
    setSaving(true);
    try {
      await onChange(value === 'manual' ? { schedule_mode: 'manual' } : { schedule_mode: 'scheduled', schedule_interval: value });
    } catch {
      // the caller already told the admin; the select shows the saved value again
    } finally {
      setSaving(false);
    }
  };

  const next = nextRunText(source.next_run_at);
  return (
    <div className="space-y-1">
      <label className="sr-only" htmlFor={`schedule-${source.id}`}>
        {t(`How ${source.name} is retrieved`, `របៀបទាញយក ${source.name}`)}
      </label>
      <div className="relative inline-flex items-center">
        {scheduled ? (
          <CalendarClock className="absolute left-2 w-3.5 h-3.5 text-emerald-600 pointer-events-none" aria-hidden />
        ) : (
          <Hand className="absolute left-2 w-3.5 h-3.5 text-slate-500 pointer-events-none" aria-hidden />
        )}
        <select
          id={`schedule-${source.id}`}
          value={scheduled ? source.schedule_interval : 'manual'}
          disabled={saving}
          onChange={e => handle(e.target.value)}
          className={`pl-7 pr-2 py-1 rounded-lg border text-[11px] font-bold disabled:opacity-60 ${
            scheduled ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-slate-50 border-slate-200 text-slate-700'
          }`}
        >
          <option value="manual">{t('Manual only', 'ដោយដៃប៉ុណ្ណោះ')}</option>
          <optgroup label={t('Automatic', 'ស្វ័យប្រវត្ត')}>
            {intervals.map(i => (
              <option key={i.value} value={i.value}>
                {language === 'km' ? i.km : i.en}
              </option>
            ))}
          </optgroup>
        </select>
      </div>
      <p className="text-[10px] text-slate-500">
        {!scheduled
          ? t('Runs when you click Retrieve', 'ដំណើរការពេលអ្នកចុច ទាញយក')
          : source.status === 'paused'
            ? t('Paused: not running', 'បានផ្អាក៖ មិនដំណើរការ')
            : !schedulerOn
              ? t('Scheduler is off on this server', 'កម្មវិធីកាលវិភាគបិទនៅលើម៉ាស៊ីននេះ')
              : next && t(`Next run ${next.en}`, `ដំណើរការបន្ទាប់ ${next.km}`)}
      </p>
    </div>
  );
}
