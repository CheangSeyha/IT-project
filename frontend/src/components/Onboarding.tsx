'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import type { User } from '@/types';
import { canGetMatchScores, getStoredUser, updateUserProfile } from '@/services/api';
import { useLanguage } from '@/lib/i18n';
import { EDUCATION_LEVELS, FIELD_SUGGESTIONS } from '@/lib/profileOptions';
import { cn } from '@/lib/utils';
import { SkillsInput } from '@/components/SkillsInput';
import { CvUploadCard } from '@/components/CvUploadCard';
import { Button, Field, inputClasses } from '@/components/ui';

const STEP_COUNT = 3;

/** Three short steps after sign-up so match scores work on the first visit. Every step can be skipped. */
export function Onboarding() {
  const router = useRouter();
  const { t, language } = useLanguage();
  const [user, setUser] = useState<User | null>(null);
  const [step, setStep] = useState(1);
  const [field, setField] = useState('');
  const [education, setEducation] = useState('');
  const [skills, setSkills] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const u = getStoredUser();
    setUser(u);
    setField(u?.field_of_study ?? '');
    setEducation(u?.education_level ?? '');
    setSkills(u?.skills ?? '');
  }, []);

  const finish = async () => {
    setSaving(true);
    try {
      const updated = await updateUserProfile({
        field_of_study: field.trim(),
        education_level: education,
        skills,
      });
      setUser(updated);
      toast.success(t('Profile saved', 'បានរក្សាទុកប្រវត្តិរូប'));
      router.push(canGetMatchScores(updated) ? '/opportunities?match=high' : '/opportunities');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("Couldn't save your profile. Try again.", 'មិនអាចរក្សាទុកប្រវត្តិរូបបានទេ។ សូមព្យាយាមម្តងទៀត។'));
    } finally {
      setSaving(false);
    }
  };

  const titles = [
    t('What do you study?', 'តើអ្នកសិក្សាអ្វី?'),
    t('What can you do?', 'តើអ្នកមានជំនាញអ្វីខ្លះ?'),
    t('Ready to see your matches', 'ត្រៀមមើលឱកាសដែលត្រូវនឹងអ្នក'),
  ];

  return (
    <div lang={language} className="min-h-screen bg-paper text-ink">
      <header className="h-16 border-b border-line bg-surface">
        <div className="max-w-2xl mx-auto h-full px-4 flex items-center justify-between">
          <span className="font-display font-bold text-lg">OpportunityHub</span>
          <Link href="/opportunities" className="text-sm font-medium text-muted hover:text-ink">
            {t('Skip for now', 'រំលងសិន')}
          </Link>
        </div>
      </header>

      <main className="max-w-2xl mx-auto px-4 py-10">
        {/* Progress: a real sequence */}
        <ol className="flex gap-2" aria-label={t('Progress', 'វឌ្ឍនភាព')}>
          {Array.from({ length: STEP_COUNT }, (_, i) => (
            <li
              key={i}
              aria-current={step === i + 1 ? 'step' : undefined}
              className={cn('h-1.5 flex-1 rounded-full', i + 1 <= step ? 'bg-primary-600' : 'bg-neutral-200')}
            >
              <span className="sr-only">{t(`Step ${i + 1} of ${STEP_COUNT}`, `ជំហានទី ${i + 1} នៃ ${STEP_COUNT}`)}</span>
            </li>
          ))}
        </ol>
        <p className="mt-6 text-sm text-muted">{t(`Step ${step} of ${STEP_COUNT}`, `ជំហានទី ${step} នៃ ${STEP_COUNT}`)}</p>
        <h1 className="mt-1 text-2xl sm:text-3xl font-bold">{titles[step - 1]}</h1>

        <div className="mt-6 bg-surface border border-line rounded-2xl p-5 sm:p-6">
          {step === 1 && (
            <div className="space-y-5">
              <p className="text-muted">
                {t('We use this to show how well each listing fits you.', 'យើងប្រើព័ត៌មាននេះដើម្បីបង្ហាញថាឱកាសនីមួយៗសមនឹងអ្នកប៉ុណ្ណា។')}
              </p>
              <Field label={t('Field of study', 'ជំនាញសិក្សា')} htmlFor="ob-field">
                <input
                  id="ob-field"
                  list="ob-field-suggestions"
                  value={field}
                  onChange={e => setField(e.target.value)}
                  placeholder={t('e.g. Computer Science', 'ឧ. វិទ្យាសាស្ត្រកុំព្យូទ័រ')}
                  className={inputClasses}
                />
                <datalist id="ob-field-suggestions">
                  {FIELD_SUGGESTIONS.map(f => (
                    <option key={f} value={f} />
                  ))}
                </datalist>
              </Field>
              <fieldset>
                <legend className="text-sm font-medium mb-2">{t('Education level', 'កម្រិតសិក្សា')}</legend>
                <div className="grid sm:grid-cols-2 gap-2">
                  {EDUCATION_LEVELS.map(level => (
                    <label
                      key={level.value}
                      className={cn(
                        'flex items-center gap-2 h-11 px-3 rounded-lg border cursor-pointer text-sm',
                        education === level.value ? 'border-primary-600 bg-primary-50' : 'border-line hover:border-neutral-300'
                      )}
                    >
                      <input
                        type="radio"
                        name="ob-education"
                        value={level.value}
                        checked={education === level.value}
                        onChange={() => setEducation(level.value)}
                        className="accent-primary-600"
                      />
                      {language === 'km' ? level.km : level.en}
                    </label>
                  ))}
                </div>
              </fieldset>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-6">
              <Field label={t('Your skills', 'ជំនាញរបស់អ្នក')} htmlFor="ob-skills" hint={t('Skills count for 60% of the match score.', 'ជំនាញមានទម្ងន់ ៦០% នៃពិន្ទុត្រូវគ្នា។')}>
                <SkillsInput id="ob-skills" value={skills} onChange={setSkills} />
              </Field>
              {user && (
                <div className="pt-5 border-t border-line">
                  <p className="text-sm font-medium mb-2">{t('Or let your CV suggest skills', 'ឬឱ្យ CV របស់អ្នកណែនាំជំនាញ')}</p>
                  <CvUploadCard
                    user={{ ...user, skills }}
                    onUserChange={u => {
                      setUser(u);
                      if (u.skills !== undefined) setSkills(u.skills ?? '');
                    }}
                  />
                </div>
              )}
            </div>
          )}

          {step === 3 && (
            <dl className="divide-y divide-line">
              {[
                [t('Field of study', 'ជំនាញសិក្សា'), field || t('Not set', 'មិនទាន់កំណត់')],
                [
                  t('Education level', 'កម្រិតសិក្សា'),
                  EDUCATION_LEVELS.find(l => l.value === education)?.[language] ?? t('Not set', 'មិនទាន់កំណត់'),
                ],
                [t('Skills', 'ជំនាញ'), skills || t('None yet', 'មិនទាន់មាន')],
              ].map(([k, v]) => (
                <div key={k} className="py-3 grid grid-cols-[9rem_1fr] gap-3">
                  <dt className="text-sm text-muted">{k}</dt>
                  <dd className="text-sm">{v}</dd>
                </div>
              ))}
            </dl>
          )}
        </div>

        <div className="mt-6 flex items-center justify-between">
          <Button variant="ghost" onClick={() => setStep(s => s - 1)} disabled={step === 1}>
            {t('Back', 'ត្រឡប់')}
          </Button>
          {step < STEP_COUNT ? (
            <Button onClick={() => setStep(s => s + 1)}>{t('Continue', 'បន្ត')}</Button>
          ) : (
            <Button onClick={finish} disabled={saving}>
              {saving ? t('Saving…', 'កំពុងរក្សាទុក…') : t('See my matches', 'មើលឱកាសដែលត្រូវនឹងខ្ញុំ')}
            </Button>
          )}
        </div>
      </main>
    </div>
  );
}
