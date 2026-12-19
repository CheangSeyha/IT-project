'use client';

import React, { useEffect, useId, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { toast } from 'sonner';
import { Opportunity, OpportunityCategory, LocationType, WorkFormat } from '@/types';
import { createOpportunity, updateOpportunity } from '@/services/api';
import { toDateInputValue } from '@/lib/utils';
import { useLanguage } from '@/lib/i18n';
import { EDUCATION_LEVELS, educationLabel, FIELD_SUGGESTIONS } from '@/lib/profileOptions';
import { Button, Field, inputClasses, textareaClasses } from '@/components/ui';

export type PosterRole = 'teacher' | 'staff';

/** What differs between a teacher's post and a staff post. Everything else is shared. */
const ROLE_SETTINGS: Record<
  PosterRole,
  { defaultCategory: OpportunityCategory; defaultFormat: WorkFormat; placeholderUrl: string; sourceName: string }
> = {
  teacher: {
    defaultCategory: 'school_work',
    defaultFormat: 'hybrid',
    placeholderUrl: 'https://opphub.kh/academic-post',
    sourceName: 'Faculty Academic Bulletin',
  },
  staff: {
    defaultCategory: 'job',
    defaultFormat: 'on_site',
    placeholderUrl: 'https://opphub.kh/verified-post',
    sourceName: 'Verified Career Center Posting',
  },
};

interface FormValues {
  title: string;
  organization: string;
  category: OpportunityCategory;
  locationType: LocationType;
  provinceCity: string;
  country: string;
  workFormat: WorkFormat;
  fieldOfStudy: string;
  educationLevel: string;
  salaryOrFunding: string;
  localBenefits: string;
  visaSponsorship: boolean;
  skills: string;
  description: string;
  requirements: string;
  sourceUrl: string;
  deadline: string;
}

function initialValues(role: PosterRole, editing: Opportunity | null): FormValues {
  const s = ROLE_SETTINGS[role];
  return {
    title: editing?.title ?? '',
    organization: editing?.organization ?? '',
    category: editing?.category ?? s.defaultCategory,
    locationType: editing?.location_type ?? 'local',
    provinceCity: editing?.province_city ?? 'Phnom Penh',
    country: editing && editing.location_type === 'international' ? editing.country : '',
    workFormat: editing?.work_format ?? s.defaultFormat,
    fieldOfStudy: editing?.field_of_study ?? '',
    educationLevel: editing?.education_level ?? '',
    salaryOrFunding: editing?.salary_or_funding ?? '',
    localBenefits: editing?.local_benefits ?? '',
    visaSponsorship: editing?.visa_sponsorship ?? false,
    skills: editing?.skills ?? '',
    description: editing?.description ?? '',
    requirements: editing?.requirements ?? '',
    // The placeholder link is ours, not the poster's: show an empty box instead.
    sourceUrl: editing && editing.source_url !== s.placeholderUrl ? editing.source_url : '',
    deadline: editing?.deadline ? toDateInputValue(editing.deadline) : '',
  };
}

interface OpportunityFormProps {
  isOpen: boolean;
  onClose: () => void;
  role: PosterRole;
  /** When set, the form opens pre-filled and saves changes to this listing. */
  editing?: Opportunity | null;
  onCreated?: (opp: Opportunity) => void;
  onUpdated?: (opp: Opportunity) => void;
}

/**
 * The one "Post opportunity" form for teachers and staff, in a dialog.
 * Grouped into Basics · Where · Details · Deadline & link. Only reports success after the API saved it.
 */
export const OpportunityForm: React.FC<OpportunityFormProps> = ({
  isOpen,
  onClose,
  role,
  editing = null,
  onCreated,
  onUpdated,
}) => {
  const { t, language } = useLanguage();
  const [v, setV] = useState<FormValues>(() => initialValues(role, editing));
  const [submitting, setSubmitting] = useState(false);
  const [deadlineError, setDeadlineError] = useState('');
  const [formError, setFormError] = useState('');
  const headingId = useId();
  const firstFieldRef = useRef<HTMLInputElement>(null);
  const isEdit = !!editing;
  const id = (name: string) => `${role}-${name}`;

  useEffect(() => {
    if (!isOpen) return;
    setV(initialValues(role, editing));
    setSubmitting(false);
    setDeadlineError('');
    setFormError('');
    firstFieldRef.current?.focus();
  }, [isOpen, editing, role]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) onClose();
    };
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [isOpen, submitting, onClose]);

  if (!isOpen) return null;

  const set = <K extends keyof FormValues>(key: K, value: FormValues[K]) => setV(prev => ({ ...prev, [key]: value }));
  const local = v.locationType === 'local';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (!v.deadline) {
      setDeadlineError(t('Choose the last day to apply.', 'សូមជ្រើសរើសថ្ងៃចុងក្រោយសម្រាប់ដាក់ពាក្យ។'));
      return;
    }
    setDeadlineError('');
    setSubmitting(true);
    const s = ROLE_SETTINGS[role];
    const payload: Partial<Opportunity> = {
      title: v.title.trim(),
      organization: v.organization.trim(),
      category: v.category,
      location_type: v.locationType,
      country: local ? 'Cambodia' : v.country.trim(),
      province_city: local ? v.provinceCity.trim() : undefined,
      work_format: v.workFormat,
      field_of_study: v.fieldOfStudy.trim() || undefined,
      education_level: v.educationLevel || undefined,
      salary_or_funding: v.salaryOrFunding.trim(),
      local_benefits: local ? v.localBenefits.trim() : undefined,
      visa_sponsorship: !local && v.visaSponsorship,
      skills: v.skills.trim(),
      description: v.description.trim(),
      requirements: v.requirements.trim(),
      source_url: v.sourceUrl.trim() || s.placeholderUrl,
      // End of the chosen day, so "deadline today" is still open all day.
      deadline: `${v.deadline}T23:59:59`,
    };
    try {
      if (isEdit && editing) {
        const updated = await updateOpportunity(editing.id, payload);
        if (updated.review_status === 'pending') {
          toast.success(t('Changes sent for review', 'បានផ្ញើការកែប្រែដើម្បីពិនិត្យ'), {
            description: t(
              'Students see the post again after an admin approves it.',
              'សិស្សនឹងឃើញការបង្ហោះម្តងទៀត បន្ទាប់ពីអ្នកគ្រប់គ្រងអនុម័ត។'
            ),
          });
        } else {
          toast.success(t('Changes saved', 'បានរក្សាទុកការកែប្រែ'));
        }
        onUpdated?.(updated);
      } else {
        const created = await createOpportunity({ ...payload, source_name: s.sourceName });
        if (created.review_status === 'pending') {
          toast.success(t('Sent for admin review', 'បានផ្ញើទៅអ្នកគ្រប់គ្រងដើម្បីពិនិត្យ'), {
            description: t(
              'Students can find it in Explore once an admin approves it. We email you the decision.',
              'សិស្សអាចរកឃើញវាក្នុងទំព័រស្វែងរក នៅពេលអ្នកគ្រប់គ្រងអនុម័ត។ យើងនឹងផ្ញើអ៊ីមែលប្រាប់អ្នក។'
            ),
          });
        } else {
          toast.success(t('Opportunity posted', 'បានបង្ហោះឱកាស'), {
            description: t('Students can find it in Explore now.', 'សិស្សអាចរកឃើញវានៅក្នុងទំព័រស្វែងរកឥឡូវនេះ។'),
          });
        }
        onCreated?.(created);
      }
      onClose();
    } catch (err) {
      const reason = err instanceof Error && err.message ? err.message : t('Check your connection and try again.', 'សូមពិនិត្យការតភ្ជាប់ ហើយព្យាយាមម្តងទៀត។');
      setFormError(
        isEdit
          ? t(`Couldn't save your changes. ${reason}`, `មិនអាចរក្សាទុកការកែប្រែបានទេ។ ${reason}`)
          : t(`Couldn't post this opportunity. ${reason}`, `មិនអាចបង្ហោះឱកាសនេះបានទេ។ ${reason}`)
      );
    } finally {
      setSubmitting(false);
    }
  };

  const teacher = role === 'teacher';

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-ink/50">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={headingId}
        className="bg-surface w-full sm:max-w-3xl max-h-[92vh] flex flex-col rounded-t-3xl sm:rounded-3xl shadow-overlay"
      >
        <div className="flex items-start justify-between gap-4 px-5 sm:px-6 py-4 border-b border-line">
          <div>
            <h2 id={headingId} className="font-display text-xl font-bold text-ink">
              {isEdit ? t('Edit opportunity', 'កែសម្រួលឱកាស') : t('Post opportunity', 'បង្ហោះឱកាស')}
            </h2>
            <p className="text-sm text-muted mt-0.5">
              {isEdit
                ? t('Changes show to students as soon as you save.', 'ការកែប្រែនឹងបង្ហាញដល់សិស្សភ្លាមៗពេលអ្នករក្សាទុក។')
                : t('It is marked as verified and listed in Explore.', 'វានឹងត្រូវបានសម្គាល់ថាបានផ្ទៀងផ្ទាត់ ហើយបង្ហាញក្នុងទំព័រស្វែងរក។')}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('Close', 'បិទ')}
            className="p-2 -mr-2 rounded-lg text-muted hover:bg-neutral-100 hover:text-ink"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 min-h-0 flex flex-col">
          <div className="flex-1 overflow-y-auto px-5 sm:px-6 py-5 space-y-7">
            <FormSection title={t('Basics', 'ព័ត៌មានមូលដ្ឋាន')}>
              <Field label={t('Title', 'ចំណងជើង')} htmlFor={id('title')} required className="sm:col-span-2">
                <input
                  ref={firstFieldRef}
                  id={id('title')}
                  required
                  value={v.title}
                  onChange={e => set('title', e.target.value)}
                  placeholder={
                    teacher
                      ? t('e.g. Research assistant, AI lab', 'ឧ. ជំនួយការស្រាវជ្រាវ មន្ទីរពិសោធន៍ AI')
                      : t('e.g. Junior network engineer', 'ឧ. វិស្វករបណ្តាញកម្រិតដំបូង')
                  }
                  className={inputClasses}
                />
              </Field>
              <Field
                label={teacher ? t('Faculty or organization', 'មហាវិទ្យាល័យ ឬស្ថាប័ន') : t('Employer or organization', 'និយោជក ឬស្ថាប័ន')}
                htmlFor={id('org')}
                required
              >
                <input
                  id={id('org')}
                  required
                  value={v.organization}
                  onChange={e => set('organization', e.target.value)}
                  className={inputClasses}
                />
              </Field>
              <Field
                label={t('Category', 'ប្រភេទ')}
                htmlFor={id('category')}
                hint={t('Seminars and workshops go under Upskilling.', 'សិក្ខាសាលា និងវគ្គបណ្តុះបណ្តាលដាក់ក្នុង វគ្គបណ្តុះបណ្តាល។')}
              >
                <select
                  id={id('category')}
                  value={v.category}
                  onChange={e => set('category', e.target.value as OpportunityCategory)}
                  className={inputClasses}
                >
                  <option value="job">{t('Job', 'ការងារ')}</option>
                  <option value="internship">{t('Internship', 'កម្មសិក្សា')}</option>
                  <option value="upskilling">{t('Upskilling', 'វគ្គបណ្តុះបណ្តាល')}</option>
                  <option value="scholarship">{t('Scholarship', 'អាហារូបករណ៍')}</option>
                  <option value="school_work">{t('School work', 'កិច្ចការសាលា')}</option>
                </select>
              </Field>
            </FormSection>

            <FormSection title={t('Where', 'ទីកន្លែង')}>
              <Field label={t('Scope', 'វិសាលភាព')} htmlFor={id('scope')}>
                <select
                  id={id('scope')}
                  value={v.locationType}
                  onChange={e => set('locationType', e.target.value as LocationType)}
                  className={inputClasses}
                >
                  <option value="local">{t('In Cambodia', 'ក្នុងប្រទេសកម្ពុជា')}</option>
                  <option value="international">{t('Overseas', 'ក្រៅប្រទេស')}</option>
                </select>
              </Field>
              {local ? (
                <Field label={teacher ? t('Campus or city', 'សាខា ឬទីក្រុង') : t('Province or city', 'ខេត្ត ឬក្រុង')} htmlFor={id('place')}>
                  <input id={id('place')} value={v.provinceCity} onChange={e => set('provinceCity', e.target.value)} className={inputClasses} />
                </Field>
              ) : (
                <Field label={t('Country', 'ប្រទេស')} htmlFor={id('place')} required>
                  <input
                    id={id('place')}
                    required
                    value={v.country}
                    onChange={e => set('country', e.target.value)}
                    placeholder={t('e.g. Japan', 'ឧ. ជប៉ុន')}
                    className={inputClasses}
                  />
                </Field>
              )}
              <Field label={t('Format', 'ទម្រង់')} htmlFor={id('format')}>
                <select
                  id={id('format')}
                  value={v.workFormat}
                  onChange={e => set('workFormat', e.target.value as WorkFormat)}
                  className={inputClasses}
                >
                  <option value="on_site">{t('On site', 'នៅកន្លែងផ្ទាល់')}</option>
                  <option value="hybrid">{t('Hybrid', 'ចម្រុះ')}</option>
                  <option value="remote">{t('Remote', 'ពីចម្ងាយ')}</option>
                </select>
              </Field>
              {local ? (
                <Field label={t('Benefits', 'អត្ថប្រយោជន៍')} htmlFor={id('benefits')}>
                  <input
                    id={id('benefits')}
                    value={v.localBenefits}
                    onChange={e => set('localBenefits', e.target.value)}
                    placeholder={t('e.g. NSSF, health insurance', 'ឧ. ប.ស.ស, ធានារ៉ាប់រងសុខភាព')}
                    className={inputClasses}
                  />
                </Field>
              ) : (
                <label className="flex items-center gap-2 self-end h-10 text-sm text-ink cursor-pointer">
                  <input
                    type="checkbox"
                    checked={v.visaSponsorship}
                    onChange={e => set('visaSponsorship', e.target.checked)}
                    className="h-4 w-4 rounded border-line text-primary-600 focus:ring-primary-600"
                  />
                  {t('Visa sponsorship included', 'មានការធានាទិដ្ឋាការ')}
                </label>
              )}
            </FormSection>

            <FormSection title={t('Details', 'ព័ត៌មានលម្អិត')}>
              <Field label={t('Description', 'ការពិពណ៌នា')} htmlFor={id('desc')} required className="sm:col-span-2">
                <textarea
                  id={id('desc')}
                  required
                  rows={4}
                  value={v.description}
                  onChange={e => set('description', e.target.value)}
                  placeholder={t('What will the student do and learn?', 'តើសិស្សនឹងធ្វើ និងរៀនអ្វីខ្លះ?')}
                  className={textareaClasses}
                />
              </Field>
              <Field label={t('Requirements', 'លក្ខខណ្ឌតម្រូវ')} htmlFor={id('reqs')} className="sm:col-span-2">
                <textarea
                  id={id('reqs')}
                  rows={2}
                  value={v.requirements}
                  onChange={e => set('requirements', e.target.value)}
                  placeholder={t('e.g. Year 3 or 4, GPA 3.0 or higher', 'ឧ. ឆ្នាំទី៣ ឬទី៤ GPA ៣.០ ឡើង')}
                  className={textareaClasses}
                />
              </Field>
              <Field
                label={t('Skills', 'ជំនាញ')}
                htmlFor={id('skills')}
                hint={t('Separate with commas. Used to match students.', 'បំបែកដោយក្បៀស។ ប្រើដើម្បីផ្គូផ្គងសិស្ស។')}
                className="sm:col-span-2"
              >
                <input
                  id={id('skills')}
                  value={v.skills}
                  onChange={e => set('skills', e.target.value)}
                  placeholder={t('e.g. Python, SQL, English', 'ឧ. Python, SQL, ភាសាអង់គ្លេស')}
                  className={inputClasses}
                />
              </Field>
              <Field label={t('Field of study', 'ជំនាញសិក្សា')} htmlFor={id('field')}>
                <input
                  id={id('field')}
                  list={id('field-options')}
                  value={v.fieldOfStudy}
                  onChange={e => set('fieldOfStudy', e.target.value)}
                  placeholder={t('Any field', 'គ្រប់ជំនាញ')}
                  className={inputClasses}
                />
                <datalist id={id('field-options')}>
                  {FIELD_SUGGESTIONS.map(f => (
                    <option key={f} value={f} />
                  ))}
                </datalist>
              </Field>
              <Field label={t('Education level', 'កម្រិតអប់រំ')} htmlFor={id('edu')}>
                <select id={id('edu')} value={v.educationLevel} onChange={e => set('educationLevel', e.target.value)} className={inputClasses}>
                  <option value="">{t('Any level', 'គ្រប់កម្រិត')}</option>
                  {EDUCATION_LEVELS.map(level => (
                    <option key={level.value} value={level.value}>
                      {educationLabel(level.value, language)}
                    </option>
                  ))}
                </select>
              </Field>
              <Field
                label={teacher ? t('Credits or stipend', 'ក្រេឌីត ឬប្រាក់ឧបត្ថម្ភ') : t('Salary or funding', 'ប្រាក់បៀវត្ស ឬមូលនិធិ')}
                htmlFor={id('pay')}
                className="sm:col-span-2"
              >
                <input
                  id={id('pay')}
                  value={v.salaryOrFunding}
                  onChange={e => set('salaryOrFunding', e.target.value)}
                  placeholder={teacher ? t('e.g. 3 credits + $150 a month', 'ឧ. ៣ ក្រេឌីត + $150 ក្នុងមួយខែ') : t('e.g. $600 to $900 a month', 'ឧ. $600 ដល់ $900 ក្នុងមួយខែ')}
                  className={inputClasses}
                />
              </Field>
            </FormSection>

            <FormSection title={t('Deadline & link', 'ថ្ងៃផុតកំណត់ និងតំណ')}>
              <Field label={t('Deadline', 'ថ្ងៃផុតកំណត់')} htmlFor={id('deadline')} required error={deadlineError}>
                <input
                  id={id('deadline')}
                  type="date"
                  required
                  min={isEdit ? undefined : toDateInputValue()}
                  value={v.deadline}
                  onChange={e => {
                    set('deadline', e.target.value);
                    if (e.target.value) setDeadlineError('');
                  }}
                  aria-invalid={!!deadlineError}
                  className={inputClasses}
                />
              </Field>
              <Field
                label={t('Application link', 'តំណដាក់ពាក្យ')}
                htmlFor={id('url')}
                hint={t('Leave empty if students apply through you.', 'ទុកទទេ ប្រសិនបើសិស្សដាក់ពាក្យតាមរយៈអ្នក។')}
              >
                <input
                  id={id('url')}
                  type="url"
                  value={v.sourceUrl}
                  onChange={e => set('sourceUrl', e.target.value)}
                  placeholder="https://"
                  className={inputClasses}
                />
              </Field>
            </FormSection>
          </div>

          <div className="px-5 sm:px-6 py-4 border-t border-line bg-paper/60 rounded-b-3xl space-y-3">
            {formError && (
              <p role="alert" className="text-sm text-danger-700 bg-danger-50 border border-danger-100 rounded-lg px-3 py-2">
                {formError}
              </p>
            )}
            <div className="flex items-center justify-end gap-2">
              <Button variant="ghost" onClick={onClose} disabled={submitting}>
                {t('Cancel', 'បោះបង់')}
              </Button>
              <Button type="submit" disabled={submitting}>
                {isEdit
                  ? submitting
                    ? t('Saving…', 'កំពុងរក្សាទុក…')
                    : t('Save changes', 'រក្សាទុកការកែប្រែ')
                  : submitting
                    ? t('Posting…', 'កំពុងបង្ហោះ…')
                    : t('Post opportunity', 'បង្ហោះឱកាស')}
              </Button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};

function FormSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <fieldset className="grid gap-x-4 gap-y-4 sm:grid-cols-2">
      <legend className="font-display text-base font-semibold text-ink mb-3 sm:col-span-2">{title}</legend>
      {children}
    </fieldset>
  );
}
