'use client';

import React, { useState } from 'react';
import { Plus, X } from 'lucide-react';
import { mergeSkills } from '@/services/api';
import { useLanguage } from '@/lib/i18n';
import { SKILL_SUGGESTIONS } from '@/lib/profileOptions';
import { inputClasses } from '@/components/ui';

/** Comma-separated skills edited as removable chips, with one-tap suggestions. */
export function SkillsInput({ value, onChange, id = 'skills-input' }: { value: string; onChange: (skills: string) => void; id?: string }) {
  const { t } = useLanguage();
  const [draft, setDraft] = useState('');
  const skills = value.split(',').map(s => s.trim()).filter(Boolean);
  const lower = new Set(skills.map(s => s.toLowerCase()));

  const add = (raw: string) => {
    const parts = raw.split(',').map(s => s.trim()).filter(Boolean);
    if (parts.length) onChange(mergeSkills(value, parts));
    setDraft('');
  };
  const remove = (skill: string) => onChange(skills.filter(s => s !== skill).join(', '));

  return (
    <div className="space-y-3">
      <div className="flex gap-2">
        <input
          id={id}
          value={draft}
          onChange={e => setDraft(e.target.value)}
          onKeyDown={e => {
            if (e.key === 'Enter' || e.key === ',') {
              e.preventDefault();
              add(draft);
            }
          }}
          placeholder={t('Type a skill and press Enter', 'វាយជំនាញ ហើយចុច Enter')}
          className={inputClasses}
        />
        <button
          type="button"
          onClick={() => add(draft)}
          disabled={!draft.trim()}
          className="h-10 px-3 rounded-lg border border-line text-sm font-medium hover:bg-neutral-50 disabled:opacity-50"
        >
          {t('Add', 'បន្ថែម')}
        </button>
      </div>

      {skills.length > 0 && (
        <ul aria-label={t('Your skills', 'ជំនាញរបស់អ្នក')} className="flex flex-wrap gap-1.5">
          {skills.map(skill => (
            <li key={skill} className="inline-flex items-center gap-1 h-8 pl-3 pr-1 rounded-full bg-primary-50 text-primary-800 text-sm">
              {skill}
              <button
                type="button"
                onClick={() => remove(skill)}
                aria-label={t(`Remove ${skill}`, `ដក ${skill} ចេញ`)}
                className="p-1 rounded-full hover:bg-primary-100"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </li>
          ))}
        </ul>
      )}

      <div>
        <p className="text-xs text-muted mb-1.5">{t('Common skills', 'ជំនាញទូទៅ')}</p>
        <div className="flex flex-wrap gap-1.5">
          {SKILL_SUGGESTIONS.filter(s => !lower.has(s.toLowerCase())).map(s => (
            <button
              key={s}
              type="button"
              onClick={() => add(s)}
              className="inline-flex items-center gap-1 h-8 px-2.5 rounded-full border border-dashed border-neutral-300 text-sm text-neutral-700 hover:border-primary-400 hover:text-primary-700"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden />
              {s}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
