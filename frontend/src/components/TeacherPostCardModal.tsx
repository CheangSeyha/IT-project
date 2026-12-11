'use client';

import React, { useEffect, useState } from 'react';
import { Opportunity, OpportunityCategory, LocationType, WorkFormat } from '@/types';
import { createOpportunity, updateOpportunity } from '@/services/api';
import { toDateInputValue } from '@/lib/utils';
import { toast } from 'sonner';
import { useLanguage } from '@/lib/i18n';
import {
  X,
  GraduationCap,
  Plus,
  Save,
} from 'lucide-react';

interface TeacherPostCardModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCardCreated: (opp: Opportunity) => void;
  /** When set, the form opens pre-filled and saves changes to this listing. */
  editing?: Opportunity | null;
  onCardUpdated?: (opp: Opportunity) => void;
}

export const TeacherPostCardModal: React.FC<TeacherPostCardModalProps> = ({
  isOpen,
  onClose,
  onCardCreated,
  editing = null,
  onCardUpdated,
}) => {
  const [title, setTitle] = useState('');
  const [organization, setOrganization] = useState('');
  const [category, setCategory] = useState<OpportunityCategory>('school_work');
  const [locationType, setLocationType] = useState<LocationType>('local');
  const [provinceCity, setProvinceCity] = useState('Phnom Penh');
  const [country, setCountry] = useState('Cambodia');
  const [workFormat, setWorkFormat] = useState<WorkFormat>('hybrid');
  const [salaryOrFunding, setSalaryOrFunding] = useState('');
  const [skills, setSkills] = useState('');
  const [description, setDescription] = useState('');
  const [requirements, setRequirements] = useState('');
  const [sourceUrl, setSourceUrl] = useState('');
  const [deadline, setDeadline] = useState('');
  const [loading, setLoading] = useState(false);
  const { t } = useLanguage();

  // Fill the form from the card being edited, or start empty for a new card.
  useEffect(() => {
    if (!isOpen) return;
    setTitle(editing?.title ?? '');
    setOrganization(editing?.organization ?? '');
    setCategory(editing?.category ?? 'school_work');
    setLocationType(editing?.location_type ?? 'local');
    setProvinceCity(editing?.province_city ?? 'Phnom Penh');
    setCountry(editing?.country ?? 'Cambodia');
    setWorkFormat(editing?.work_format ?? 'hybrid');
    setSalaryOrFunding(editing?.salary_or_funding ?? '');
    setSkills(editing?.skills ?? '');
    setDescription(editing?.description ?? '');
    setRequirements(editing?.requirements ?? '');
    setSourceUrl(editing && editing.source_url !== 'https://opphub.kh/academic-post' ? editing.source_url : '');
    setDeadline(editing?.deadline ? toDateInputValue(editing.deadline) : '');
    setLoading(false);
  }, [isOpen, editing]);

  if (!isOpen) return null;

  const isEdit = !!editing;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title || !description) {
      toast.error(t('Please enter a title and description', 'សូមបញ្ចូលចំណងជើង និងការពិពណ៌នា'));
      return;
    }
    if (!deadline) {
      toast.error(t('Please choose an application deadline', 'សូមជ្រើសរើសថ្ងៃផុតកំណត់ដាក់ពាក្យ'));
      return;
    }

    setLoading(true);
    try {
      const oppPayload: Partial<Opportunity> = {
        title,
        organization,
        category,
        location_type: locationType,
        country: locationType === 'local' ? 'Cambodia' : country,
        province_city: locationType === 'local' ? provinceCity : undefined,
        work_format: workFormat,
        salary_or_funding: salaryOrFunding,
        skills,
        description,
        requirements,
        source_url: sourceUrl || 'https://opphub.kh/academic-post',
        // End of the chosen day, so "deadline today" is still open all day.
        deadline: `${deadline}T23:59:59`,
      };

      if (isEdit && editing) {
        const updated = await updateOpportunity(editing.id, oppPayload);
        toast.success(t('Changes saved', 'បានរក្សាទុកការកែប្រែ'), { description: t(`"${updated.title}" was updated.`, `បានធ្វើបច្ចុប្បន្នភាព "${updated.title}"។`) });
        onCardUpdated?.(updated);
        onClose();
        return;
      }

      const created = await createOpportunity({ ...oppPayload, source_name: 'Faculty Academic Bulletin' });
      toast.success(t('Academic Opportunity Card Created!', 'បានបង្កើតកាតឱកាសសិក្សា!'), {
        description: t(
          `"${title}" has been published to student search and your dashboard.`,
          `"${title}" ត្រូវបានផ្សព្វផ្សាយទៅកាន់ការស្វែងរករបស់សិស្ស និងផ្ទាំងគ្រប់គ្រងរបស់អ្នក។`
        ),
      });

      onCardCreated(created);
      onClose();
    } catch (err) {
      const reason = err instanceof Error ? err.message : '';
      toast.error(isEdit ? t('Couldn\'t save your changes', 'មិនអាចរក្សាទុកការកែប្រែបានទេ') : t('Failed to publish opportunity', 'មិនអាចផ្សព្វផ្សាយឱកាសបានទេ'), {
        description: reason || t('Check your connection and try again.', 'សូមពិនិត្យការតភ្ជាប់ ហើយព្យាយាមម្តងទៀត។'),
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-150">
      <div className="bg-white rounded-3xl max-w-xl w-full max-h-[90vh] overflow-y-auto shadow-2xl border border-slate-100">
        {/* Header */}
        <div className="p-5 border-b border-slate-100 flex items-center justify-between bg-purple-50/50 sticky top-0 bg-white z-10">
          <div className="flex items-center space-x-2.5">
            <div className="p-2.5 rounded-2xl bg-purple-100 text-purple-700">
              <GraduationCap className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-black text-slate-900">
                {isEdit ? t('Edit Card', 'កែសម្រួលកាត') : t('Post School Work or Academic Opportunity', 'បង្ហោះកិច្ចការសាលា ឬឱកាសសិក្សា')}
              </h3>
              <p className="text-[0.75rem] text-slate-500">{t('Teacher & Professor Opportunity Creation Gateway', 'ច្រកបង្កើតឱកាសសម្រាប់គ្រូ & សាស្ត្រាចារ្យ')}</p>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label={t('Close', 'បិទ')}
            className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4 text-xs">
          <div>
            <label className="block font-bold text-slate-700 mb-1">
              {t('Card / Opportunity Title *', 'ចំណងជើងកាត / ឱកាស *')}
            </label>
            <input
              type="text"
              required
              placeholder={t('e.g. Research Assistant in Generative AI, Final Year Capstone Project', 'ឧ. ជំនួយការស្រាវជ្រាវ Generative AI, គម្រោងបញ្ចប់ការសិក្សា')}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full bg-slate-50 border border-slate-200 rounded-2xl px-3 py-2 text-xs focus:outline-none focus:border-purple-500 focus:bg-white"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-slate-700 mb-1">
                {t('Faculty / Department / Lab *', 'មហាវិទ្យាល័យ / ដេប៉ាតឺម៉ង់ / មន្ទីរពិសោធន៍ *')}
              </label>
              <input
                type="text"
                required
                value={organization}
                onChange={(e) => setOrganization(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 rounded-2xl px-3 py-2 text-xs focus:outline-none focus:border-purple-500 focus:bg-white"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">{t('Category', 'ប្រភេទ')}</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as OpportunityCategory)}
                className="w-full bg-slate-50 border border-slate-200 rounded-2xl px-3 py-2 text-xs font-bold text-slate-800 focus:outline-none focus:border-purple-500 focus:bg-white"
              >
                <option value="school_work">{t('School Work / Academic Project', 'កិច្ចការសាលា / គម្រោងសិក្សា')}</option>
                <option value="internship">{t('Internship', 'កម្មសិក្សា')}</option>
                <option value="scholarship">{t('Graduate Scholarship', 'អាហារូបករណ៍ក្រោយបរិញ្ញាបត្រ')}</option>
                <option value="upskilling">{t('Upskilling / Bootcamp', 'វគ្គបណ្តុះបណ្តាល / Bootcamp')}</option>
                <option value="job">{t('Job', 'ការងារ')}</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-slate-700 mb-1">{t('Scope', 'វិសាលភាព')}</label>
              <select
                value={locationType}
                onChange={(e) => setLocationType(e.target.value as LocationType)}
                className="w-full bg-slate-50 border border-slate-200 rounded-2xl px-3 py-2 text-xs font-bold text-slate-800 focus:outline-none focus:border-purple-500 focus:bg-white"
              >
                <option value="local">{t('Local (Cambodia)', 'ក្នុងស្រុក (កម្ពុជា)')}</option>
                <option value="international">{t('International (Overseas)', 'អន្តរជាតិ (ក្រៅប្រទេស)')}</option>
              </select>
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">
                {locationType === 'local' ? t('Campus / City', 'សាខា / ទីក្រុង') : t('Host Country', 'ប្រទេសម្ចាស់ផ្ទះ')}
              </label>
              {locationType === 'local' ? (
                <input
                  type="text"
                  value={provinceCity}
                  onChange={(e) => setProvinceCity(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-2xl px-3 py-2 text-xs focus:outline-none focus:border-purple-500 focus:bg-white"
                />
              ) : (
                <input
                  type="text"
                  value={country}
                  onChange={(e) => setCountry(e.target.value)}
                  placeholder={t('e.g. Japan, UK', 'ឧ. ជប៉ុន, អង់គ្លេស')}
                  className="w-full bg-slate-50 border border-slate-200 rounded-2xl px-3 py-2 text-xs focus:outline-none focus:border-purple-500 focus:bg-white"
                />
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-slate-700 mb-1">
                {t('Academic Credits / Stipend', 'ក្រេឌីតសិក្សា / ប្រាក់ឧបត្ថម្ភ')}
              </label>
              <input
                type="text"
                placeholder={t('e.g. 6 Credits + $250/mo, Tuition Waiver', 'ឧ. ៦ ក្រេឌីត + $250/ខែ, លើកលែងថ្លៃសិក្សា')}
                value={salaryOrFunding}
                onChange={(e) => setSalaryOrFunding(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 rounded-2xl px-3 py-2 text-xs focus:outline-none focus:border-purple-500 focus:bg-white"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">{t('Work Format', 'ទម្រង់ការងារ')}</label>
              <select
                value={workFormat}
                onChange={(e) => setWorkFormat(e.target.value as WorkFormat)}
                className="w-full bg-slate-50 border border-slate-200 rounded-2xl px-3 py-2 text-xs font-bold text-slate-800 focus:outline-none focus:border-purple-500 focus:bg-white"
              >
                <option value="hybrid">{t('Hybrid', 'ចម្រុះ (Hybrid)')}</option>
                <option value="on_site">{t('On-Site Lab / Campus', 'នៅមន្ទីរពិសោធន៍ / សាខាផ្ទាល់')}</option>
                <option value="remote">{t('100% Remote', 'ពីចម្ងាយ ១០០%')}</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block font-bold text-slate-700 mb-1">
              {t('Required Skills / Tools (Comma-separated)', 'ជំនាញ / ឧបករណ៍ដែលត្រូវការ (បំបែកដោយក្បៀស)')}
            </label>
            <input
              type="text"
              placeholder={t('e.g. Python, PyTorch, Research Writing, SQL', 'ឧ. Python, PyTorch, ការសរសេរស្រាវជ្រាវ, SQL')}
              value={skills}
              onChange={(e) => setSkills(e.target.value)}
              className="w-full bg-slate-50 border border-slate-200 rounded-2xl px-3 py-2 text-xs focus:outline-none focus:border-purple-500 focus:bg-white"
            />
          </div>

          <div>
            <label className="block font-bold text-slate-700 mb-1">
              {t('Project Description & Responsibilities *', 'ការពិពណ៌នាគម្រោង & ភារកិច្ច *')}
            </label>
            <textarea
              required
              rows={3}
              placeholder={t('Describe the research goals, tasks, learning outcomes, and expectations...', 'ពិពណ៌នាពីគោលដៅស្រាវជ្រាវ ភារកិច្ច លទ្ធផលសិក្សា និងការរំពឹងទុក...')}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full bg-slate-50 border border-slate-200 rounded-2xl p-3 text-xs focus:outline-none focus:border-purple-500 focus:bg-white"
            />
          </div>

          <div>
            <label className="block font-bold text-slate-700 mb-1">
              {t('Eligibility & Prerequisites', 'លក្ខខណ្ឌ & តម្រូវការជាមុន')}
            </label>
            <textarea
              rows={2}
              placeholder={t('Prerequisites, target cohort (Year 3/4), or minimum GPA...', 'តម្រូវការជាមុន ក្រុមគោលដៅ (ឆ្នាំទី៣/៤) ឬ GPA អប្បបរមា...')}
              value={requirements}
              onChange={(e) => setRequirements(e.target.value)}
              className="w-full bg-slate-50 border border-slate-200 rounded-2xl p-3 text-xs focus:outline-none focus:border-purple-500 focus:bg-white"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-slate-700 mb-1">
                {t('Department Bulletin / Lab URL', 'តំណព្រឹត្តិបត្រដេប៉ាតឺម៉ង់ / មន្ទីរពិសោធន៍')}
              </label>
              <input
                type="url"
                placeholder="https://cadt.edu.kh/lab"
                value={sourceUrl}
                onChange={(e) => setSourceUrl(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 rounded-2xl px-3 py-2 text-xs focus:outline-none focus:border-purple-500 focus:bg-white"
              />
            </div>
            <div>
              <label htmlFor="teacher-deadline" className="block font-bold text-slate-700 mb-1">
                {t('Deadline *', 'ថ្ងៃផុតកំណត់ *')}
              </label>
              <input
                id="teacher-deadline"
                type="date"
                required
                min={isEdit ? undefined : toDateInputValue()}
                value={deadline}
                onChange={(e) => setDeadline(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 rounded-2xl px-3 py-2 text-xs focus:outline-none focus:border-purple-500 focus:bg-white"
              />
            </div>
          </div>

          <div className="pt-4 border-t border-slate-100 flex items-center justify-between">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold rounded-xl text-slate-600 hover:bg-slate-100"
            >
              {t('Cancel', 'បោះបង់')}
            </button>
            <button
              type="submit"
              disabled={loading}
              className="px-5 py-2.5 bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-700 hover:to-indigo-700 text-white text-xs font-bold rounded-2xl shadow-md shadow-purple-600/25 flex items-center space-x-2 active:scale-95 transition-all disabled:opacity-50"
            >
              {isEdit ? <Save className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
              <span>
                {isEdit
                  ? loading ? t('Saving…', 'កំពុងរក្សាទុក…') : t('Save Changes', 'រក្សាទុកការកែប្រែ')
                  : loading ? t('Publishing Card...', 'កំពុងផ្សព្វផ្សាយកាត...') : t('Publish Academic Card', 'ផ្សព្វផ្សាយកាតសិក្សា')}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
