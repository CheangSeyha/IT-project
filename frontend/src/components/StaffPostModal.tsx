'use client';

import React, { useEffect, useState } from 'react';
import { Opportunity, OpportunityCategory, LocationType, WorkFormat } from '@/types';
import { createOpportunity, updateOpportunity } from '@/services/api';
import { toDateInputValue } from '@/lib/utils';
import { X, ShieldCheck, Plus, Check, Save } from 'lucide-react';
import { toast } from 'sonner';
import { useLanguage } from '@/lib/i18n';

interface StaffPostModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAddOpportunity: (opp: Opportunity) => void;
  /** When set, the form opens pre-filled and saves changes to this listing. */
  editing?: Opportunity | null;
  onUpdateOpportunity?: (opp: Opportunity) => void;
}

export const StaffPostModal: React.FC<StaffPostModalProps> = ({
  isOpen,
  onClose,
  onAddOpportunity,
  editing = null,
  onUpdateOpportunity,
}) => {
  const [title, setTitle] = useState('');
  const [organization, setOrganization] = useState('');
  const [category, setCategory] = useState<OpportunityCategory>('job');
  const [locationType, setLocationType] = useState<LocationType>('local');
  const [provinceCity, setProvinceCity] = useState('Phnom Penh');
  const [country, setCountry] = useState('Cambodia');
  const [workFormat, setWorkFormat] = useState<WorkFormat>('on_site');
  const [salaryOrFunding, setSalaryOrFunding] = useState('');
  const [localBenefits, setLocalBenefits] = useState('');
  const [visaSponsorship, setVisaSponsorship] = useState(false);
  const [skills, setSkills] = useState('');
  const [description, setDescription] = useState('');
  const [requirements, setRequirements] = useState('');
  const [sourceUrl, setSourceUrl] = useState('');
  const [deadline, setDeadline] = useState('');
  const [success, setSuccess] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const { t } = useLanguage();

  // Fill the form from the listing being edited, or start empty for a new post.
  useEffect(() => {
    if (!isOpen) return;
    setTitle(editing?.title ?? '');
    setOrganization(editing?.organization ?? '');
    setCategory(editing?.category ?? 'job');
    setLocationType(editing?.location_type ?? 'local');
    setProvinceCity(editing?.province_city ?? 'Phnom Penh');
    setCountry(editing?.country ?? 'Cambodia');
    setWorkFormat(editing?.work_format ?? 'on_site');
    setSalaryOrFunding(editing?.salary_or_funding ?? '');
    setLocalBenefits(editing?.local_benefits ?? '');
    setVisaSponsorship(editing?.visa_sponsorship ?? false);
    setSkills(editing?.skills ?? '');
    setDescription(editing?.description ?? '');
    setRequirements(editing?.requirements ?? '');
    setSourceUrl(editing && editing.source_url !== 'https://opphub.kh/verified-post' ? editing.source_url : '');
    setDeadline(editing?.deadline ? toDateInputValue(editing.deadline) : '');
    setSuccess(false);
    setSubmitting(false);
  }, [isOpen, editing]);

  if (!isOpen) return null;

  const isEdit = !!editing;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!deadline) {
      toast.error(t('Please choose an application deadline', 'សូមជ្រើសរើសថ្ងៃផុតកំណត់ដាក់ពាក្យ'));
      return;
    }
    setSubmitting(true);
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
        local_benefits: locationType === 'local' ? localBenefits : undefined,
        visa_sponsorship: visaSponsorship,
        skills,
        description,
        requirements,
        source_url: sourceUrl || 'https://opphub.kh/verified-post',
        // End of the chosen day, so "deadline today" is still open all day.
        deadline: `${deadline}T23:59:59`,
      };

      if (isEdit && editing) {
        const updated = await updateOpportunity(editing.id, oppPayload);
        onUpdateOpportunity?.(updated);
        toast.success(t('Changes saved', 'បានរក្សាទុកការកែប្រែ'), { description: t(`"${updated.title}" was updated.`, `បានធ្វើបច្ចុប្បន្នភាព "${updated.title}"។`) });
        onClose();
        return;
      }

      const created = await createOpportunity({ ...oppPayload, source_name: 'Verified Career Center Posting' });
      onAddOpportunity(created);
      setSuccess(true);
      setTimeout(() => {
        setSuccess(false);
        onClose();
      }, 1000);
    } catch (err) {
      const reason = err instanceof Error ? err.message : '';
      toast.error(isEdit ? t('Couldn\'t save your changes', 'មិនអាចរក្សាទុកការកែប្រែបានទេ') : t('Failed to publish opportunity', 'មិនអាចផ្សព្វផ្សាយឱកាសបានទេ'), {
        description: reason || t('Check your connection and try again.', 'សូមពិនិត្យការតភ្ជាប់ ហើយព្យាយាមម្តងទៀត។'),
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-150">
      <div className="bg-white rounded-3xl max-w-xl w-full max-h-[90vh] overflow-y-auto shadow-2xl border border-gray-100">
        {/* Header */}
        <div className="p-5 border-b border-gray-100 flex items-center justify-between bg-emerald-50/50 sticky top-0 bg-white z-10">
          <div className="flex items-center space-x-2">
            <div className="p-2 rounded-xl bg-emerald-100 text-emerald-700">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-gray-900">
                {isEdit ? t('Edit Opportunity', 'កែសម្រួលឱកាស') : t('Post Verified Opportunity', 'បង្ហោះឱកាសដែលបានផ្ទៀងផ្ទាត់')}
              </h3>
              <p className="text-[0.75rem] text-gray-500">{t('Career Officer & Institutional Publishing Portal', 'ច្រកផ្សព្វផ្សាយសម្រាប់មន្ត្រីការងារ & ស្ថាប័ន')}</p>
            </div>
          </div>
          <button onClick={onClose} aria-label={t('Close', 'បិទ')} className="p-1 rounded-lg text-gray-400 hover:text-gray-700">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4 text-xs">
          <div>
            <label className="block font-bold text-gray-700 mb-1">{t('Opportunity Title *', 'ចំណងជើងឱកាស *')}</label>
            <input
              type="text"
              required
              placeholder={t('e.g. Junior Cybersecurity Engineer, ASEAN Tech Internship', 'ឧ. វិស្វករសន្តិសុខសាយប័រកម្រិតដំបូង, កម្មសិក្សាបច្ចេកវិទ្យា ASEAN')}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-blue-500"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-gray-700 mb-1">{t('Organization / Employer *', 'ស្ថាប័ន / និយោជក *')}</label>
              <input
                type="text"
                required
                placeholder={t('e.g. Smart Axiata, Wing, Ministry', 'ឧ. Smart Axiata, Wing, ក្រសួង')}
                value={organization}
                onChange={(e) => setOrganization(e.target.value)}
                className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-blue-500"
              />
            </div>
            <div>
              <label className="block font-bold text-gray-700 mb-1">{t('Category', 'ប្រភេទ')}</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as OpportunityCategory)}
                className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-blue-500 capitalize"
              >
                <option value="job">{t('Job', 'ការងារ')}</option>
                <option value="internship">{t('Internship', 'កម្មសិក្សា')}</option>
                <option value="upskilling">{t('Upskilling', 'វគ្គបណ្តុះបណ្តាល')}</option>
                <option value="scholarship">{t('Scholarship', 'អាហារូបករណ៍')}</option>
                <option value="school_work">{t('School work', 'កិច្ចការសាលា')}</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-gray-700 mb-1">{t('Scope', 'វិសាលភាព')}</label>
              <select
                value={locationType}
                onChange={(e) => setLocationType(e.target.value as LocationType)}
                className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-blue-500"
              >
                <option value="local">{t('Local (Cambodia)', 'ក្នុងស្រុក (កម្ពុជា)')}</option>
                <option value="international">{t('International (Overseas)', 'អន្តរជាតិ (ក្រៅប្រទេស)')}</option>
              </select>
            </div>
            <div>
              <label className="block font-bold text-gray-700 mb-1">
                {locationType === 'local' ? t('Province / City', 'ខេត្ត / ក្រុង') : t('Host Country', 'ប្រទេសម្ចាស់ផ្ទះ')}
              </label>
              {locationType === 'local' ? (
                <input
                  type="text"
                  value={provinceCity}
                  onChange={(e) => setProvinceCity(e.target.value)}
                  className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-blue-500"
                />
              ) : (
                <input
                  type="text"
                  placeholder={t('e.g. Japan, Singapore', 'ឧ. ជប៉ុន, សិង្ហបុរី')}
                  value={country}
                  onChange={(e) => setCountry(e.target.value)}
                  className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-blue-500"
                />
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block font-bold text-gray-700 mb-1">{t('Compensation / Funding', 'ប្រាក់បៀវត្ស / មូលនិធិ')}</label>
              <input
                type="text"
                placeholder={t('e.g. $700 - $1,100 / month, Fully Funded', 'ឧ. $700 - $1,100 / ខែ, ឧបត្ថម្ភពេញលេញ')}
                value={salaryOrFunding}
                onChange={(e) => setSalaryOrFunding(e.target.value)}
                className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-blue-500"
              />
            </div>
            <div>
              <label className="block font-bold text-gray-700 mb-1">{t('Work / Program Format', 'ទម្រង់ការងារ / កម្មវិធី')}</label>
              <select
                value={workFormat}
                onChange={(e) => setWorkFormat(e.target.value as WorkFormat)}
                className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-blue-500"
              >
                <option value="on_site">{t('On-Site', 'នៅកន្លែងផ្ទាល់')}</option>
                <option value="hybrid">{t('Hybrid', 'ចម្រុះ (Hybrid)')}</option>
                <option value="remote">{t('100% Remote', 'ពីចម្ងាយ ១០០%')}</option>
              </select>
            </div>
            <div className="col-span-2 sm:col-span-1">
              <label htmlFor="staff-deadline" className="block font-bold text-gray-700 mb-1">{t('Deadline *', 'ថ្ងៃផុតកំណត់ *')}</label>
              <input
                id="staff-deadline"
                type="date"
                required
                min={isEdit ? undefined : toDateInputValue()}
                value={deadline}
                onChange={(e) => setDeadline(e.target.value)}
                className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-blue-500"
              />
            </div>
          </div>

          <div>
            <label className="block font-bold text-gray-700 mb-1">{t('Required Skills (Comma-separated)', 'ជំនាញដែលត្រូវការ (បំបែកដោយក្បៀស)')}</label>
            <input
              type="text"
              placeholder={t('e.g. Python, React, Cybersecurity, English', 'ឧ. Python, React, សន្តិសុខសាយប័រ, ភាសាអង់គ្លេស')}
              value={skills}
              onChange={(e) => setSkills(e.target.value)}
              className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-blue-500"
            />
          </div>

          <div>
            <label className="block font-bold text-gray-700 mb-1">{t('Role Description *', 'ការពិពណ៌នាតួនាទី *')}</label>
            <textarea
              required
              rows={3}
              placeholder={t('Provide a detailed overview of the opportunity...', 'សូមផ្តល់ព័ត៌មានលម្អិតអំពីឱកាសនេះ...')}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full bg-white border border-gray-200 rounded-xl p-3 text-xs focus:outline-none focus:border-blue-500"
            />
          </div>

          <div>
            <label className="block font-bold text-gray-700 mb-1">{t('Key Requirements & Eligibility', 'លក្ខខណ្ឌតម្រូវ & សិទ្ធិដាក់ពាក្យ')}</label>
            <textarea
              rows={2}
              placeholder={t('Eligibility criteria, GPA, or required qualifications...', 'លក្ខខណ្ឌ GPA ឬគុណវុឌ្ឍិដែលត្រូវការ...')}
              value={requirements}
              onChange={(e) => setRequirements(e.target.value)}
              className="w-full bg-white border border-gray-200 rounded-xl p-3 text-xs focus:outline-none focus:border-blue-500"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-gray-700 mb-1">{t('Application URL', 'តំណដាក់ពាក្យ')}</label>
              <input
                type="url"
                placeholder="https://company.com/apply"
                value={sourceUrl}
                onChange={(e) => setSourceUrl(e.target.value)}
                className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-blue-500"
              />
            </div>
            <div>
              <label className="block font-bold text-gray-700 mb-1">{t('Benefits or Local Perks', 'អត្ថប្រយោជន៍ ឬការឧបត្ថម្ភក្នុងស្រុក')}</label>
              <input
                type="text"
                placeholder={t('e.g. NSSF, Insurance, Flight allowance', 'ឧ. ប.ស.ស, ធានារ៉ាប់រង, ប្រាក់ឧបត្ថម្ភជើងហោះហើរ')}
                value={localBenefits}
                onChange={(e) => setLocalBenefits(e.target.value)}
                className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-blue-500"
              />
            </div>
          </div>

          <div className="pt-1">
            <label className="flex items-center space-x-2 cursor-pointer">
              <input
                type="checkbox"
                checked={visaSponsorship}
                onChange={(e) => setVisaSponsorship(e.target.checked)}
                className="rounded border-gray-300 text-emerald-600 focus:ring-emerald-500 h-4 w-4"
              />
              <span className="text-xs text-gray-700 font-semibold">{t('Includes International Visa Sponsorship', 'រាប់បញ្ចូលការធានាទិដ្ឋាការអន្តរជាតិ')}</span>
            </label>
          </div>

          {/* Footer */}
          <div className="pt-4 border-t border-gray-100 flex items-center justify-between">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold rounded-xl text-gray-600 hover:bg-gray-100"
            >
              {t('Cancel', 'បោះបង់')}
            </button>
            <button
              type="submit"
              disabled={submitting || success}
              className="px-5 py-2 text-xs font-semibold rounded-xl bg-emerald-600 text-white hover:bg-emerald-700 flex items-center space-x-1.5 shadow-md shadow-emerald-600/20 disabled:opacity-60"
            >
              {isEdit ? (
                <>
                  <Save className="w-4 h-4 text-white" />
                  <span>{submitting ? t('Saving…', 'កំពុងរក្សាទុក…') : t('Save Changes', 'រក្សាទុកការកែប្រែ')}</span>
                </>
              ) : success ? (
                <>
                  <Check className="w-4 h-4 text-white" />
                  <span>{t('Published Successfully!', 'បានផ្សព្វផ្សាយដោយជោគជ័យ!')}</span>
                </>
              ) : (
                <>
                  <Plus className="w-4 h-4 text-white" />
                  <span>{submitting ? t('Publishing…', 'កំពុងផ្សព្វផ្សាយ…') : t('Publish Verified Opportunity', 'ផ្សព្វផ្សាយឱកាសដែលបានផ្ទៀងផ្ទាត់')}</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
