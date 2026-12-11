'use client';

import React from 'react';
import { GraduationCap, Presentation, BriefcaseBusiness, UserRound } from 'lucide-react';
import { useLanguage } from '@/lib/i18n';
import { cn } from '@/lib/utils';

export type SignupRole = 'student' | 'teacher' | 'staff' | 'public';

const ROLES: { id: SignupRole; icon: React.ComponentType<{ className?: string }>; en: [string, string]; km: [string, string] }[] = [
  { id: 'student', icon: GraduationCap, en: ['Student', 'Find, save and track opportunities'], km: ['សិស្ស / និស្សិត', 'ស្វែងរក រក្សាទុក និងតាមដានឱកាស'] },
  { id: 'teacher', icon: Presentation, en: ['Teacher', 'Post school work and curate lists'], km: ['គ្រូ / សាស្ត្រាចារ្យ', 'ប្រកាសកិច្ចការសាលា និងរៀបចំបញ្ជី'] },
  { id: 'staff', icon: BriefcaseBusiness, en: ['Career staff', 'Post verified listings, see analytics'], km: ['បុគ្គលិកអាជីព', 'ប្រកាសឱកាសផ្លូវការ មើលការវិភាគ'] },
  { id: 'public', icon: UserRound, en: ['Job seeker', 'Not a student, looking for work'], km: ['អ្នកស្វែងរកការងារ', 'មិនមែនសិស្ស កំពុងរកការងារ'] },
];

/** Radio cards: one choice, keyboard friendly (arrow keys move between them). */
export function RolePicker({ value, onChange }: { value: SignupRole; onChange: (role: SignupRole) => void }) {
  const { t, language } = useLanguage();
  return (
    <fieldset>
      <legend className="text-sm font-medium text-ink mb-2">{t('I am a…', 'ខ្ញុំជា…')}</legend>
      <div className="grid grid-cols-2 gap-2">
        {ROLES.map(role => {
          const Icon = role.icon;
          const [title, desc] = language === 'km' ? role.km : role.en;
          const selected = value === role.id;
          return (
            <label
              key={role.id}
              className={cn(
                'relative flex gap-2.5 p-3 rounded-lg border cursor-pointer transition-colors',
                'has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-primary-600',
                selected ? 'border-primary-600 bg-primary-50' : 'border-line bg-surface hover:border-neutral-300'
              )}
            >
              <input
                type="radio"
                name="signup-role"
                value={role.id}
                checked={selected}
                onChange={() => onChange(role.id)}
                className="sr-only"
              />
              <Icon className={cn('w-5 h-5 shrink-0 mt-0.5', selected ? 'text-primary-700' : 'text-muted')} />
              <span className="min-w-0">
                <span className="block text-sm font-semibold text-ink">{title}</span>
                <span className="block text-xs text-muted leading-snug">{desc}</span>
              </span>
            </label>
          );
        })}
      </div>
      {(value === 'teacher' || value === 'staff') && (
        <p role="note" className="mt-2 text-sm text-teacher-800 bg-teacher-50 border border-teacher-200 rounded-lg px-3 py-2">
          {t(
            `${value === 'teacher' ? 'Teacher' : 'Career staff'} accounts need admin approval. Until then you can use OpportunityHub as a student.`,
            `គណនី${value === 'teacher' ? 'គ្រូ' : 'បុគ្គលិកអាជីព'}ត្រូវការការអនុម័តពីអ្នកគ្រប់គ្រង។ ក្នុងពេលនេះ អ្នកអាចប្រើជាសិស្សបាន។`
          )}
        </p>
      )}
    </fieldset>
  );
}
