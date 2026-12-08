'use client';

import React, { useState, useEffect } from 'react';
import { Opportunity, OpportunityCategory, LocationType, WorkFormat } from '@/types';
import { createOpportunity, updateOpportunity } from '@/services/api';
import { X, Database, Plus, Save } from 'lucide-react';
import { toast } from 'sonner';

interface AdminAddOpportunityModalProps {
  isOpen: boolean;
  onClose: () => void;
  editingOpportunity?: Opportunity | null;
  onSaved: (opp: Opportunity, isEdit: boolean) => void;
}

export const AdminAddOpportunityModal: React.FC<AdminAddOpportunityModalProps> = ({
  isOpen,
  onClose,
  editingOpportunity,
  onSaved,
}) => {
  const [title, setTitle] = useState('');
  const [organization, setOrganization] = useState('');
  const [category, setCategory] = useState<OpportunityCategory>('internship');
  const [locationType, setLocationType] = useState<LocationType>('local');
  const [country, setCountry] = useState('Cambodia');
  const [provinceCity, setProvinceCity] = useState('Phnom Penh');
  const [workFormat, setWorkFormat] = useState<WorkFormat>('on_site');
  const [fieldOfStudy, setFieldOfStudy] = useState('');
  const [educationLevel, setEducationLevel] = useState('');
  const [salaryOrFunding, setSalaryOrFunding] = useState('');
  const [skills, setSkills] = useState('');
  const [deadline, setDeadline] = useState('');
  const [sourceName, setSourceName] = useState('Admin Centralized Entry');
  const [sourceUrl, setSourceUrl] = useState('');
  const [description, setDescription] = useState('');
  const [requirements, setRequirements] = useState('');
  const [visaSponsorship, setVisaSponsorship] = useState(false);
  const [isVerified, setIsVerified] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (editingOpportunity) {
      setTitle(editingOpportunity.title);
      setOrganization(editingOpportunity.organization);
      setCategory(editingOpportunity.category);
      setLocationType(editingOpportunity.location_type);
      setCountry(editingOpportunity.country || 'Cambodia');
      setProvinceCity(editingOpportunity.province_city || '');
      setWorkFormat(editingOpportunity.work_format);
      setFieldOfStudy(editingOpportunity.field_of_study || '');
      setEducationLevel(editingOpportunity.education_level || '');
      setSalaryOrFunding(editingOpportunity.salary_or_funding || '');
      setSkills(editingOpportunity.skills || '');
      setDeadline(editingOpportunity.deadline ? editingOpportunity.deadline.slice(0, 10) : '');
      setSourceName(editingOpportunity.source_name || 'Admin Centralized Entry');
      setSourceUrl(editingOpportunity.source_url || '');
      setDescription(editingOpportunity.description || '');
      setRequirements(editingOpportunity.requirements || '');
      setVisaSponsorship(Boolean(editingOpportunity.visa_sponsorship));
      setIsVerified(Boolean(editingOpportunity.is_verified));
    } else {
      setTitle('');
      setOrganization('');
      setCategory('internship');
      setLocationType('local');
      setCountry('Cambodia');
      setProvinceCity('Phnom Penh');
      setWorkFormat('on_site');
      setFieldOfStudy('');
      setEducationLevel('');
      setSalaryOrFunding('');
      setSkills('');
      setDeadline('');
      setSourceName('Admin Centralized Entry');
      setSourceUrl('');
      setDescription('');
      setRequirements('');
      setVisaSponsorship(false);
      setIsVerified(true);
    }
  }, [editingOpportunity, isOpen]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload: Partial<Opportunity> = {
        title: title.trim(),
        organization: organization.trim(),
        category,
        location_type: locationType,
        country: locationType === 'local' ? 'Cambodia' : country.trim() || 'International',
        province_city: locationType === 'local' ? provinceCity.trim() || 'Phnom Penh' : provinceCity.trim() || undefined,
        work_format: workFormat,
        field_of_study: fieldOfStudy.trim() || undefined,
        education_level: educationLevel.trim() || undefined,
        salary_or_funding: salaryOrFunding.trim() || undefined,
        skills: skills.trim() || undefined,
        deadline: deadline ? new Date(`${deadline}T23:59:00Z`).toISOString() : undefined,
        source_name: sourceName.trim() || 'Admin Centralized Entry',
        source_url: sourceUrl.trim() || 'https://opphub.kh/centralized',
        description: description.trim(),
        requirements: requirements.trim() || undefined,
        visa_sponsorship: visaSponsorship,
        is_verified: isVerified,
      };

      if (editingOpportunity) {
        const updated = await updateOpportunity(editingOpportunity.id, payload);
        toast.success('Opportunity data updated');
        onSaved(updated, true);
      } else {
        const created = await createOpportunity(payload);
        toast.success('Opportunity data added to centralized catalog');
        onSaved(created, false);
      }
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save opportunity data');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
      <div className="bg-white rounded-3xl max-w-2xl w-full max-h-[90vh] overflow-y-auto shadow-2xl border border-slate-200/80">
        <div className="p-5 border-b border-slate-100 flex items-center justify-between bg-slate-50/90 sticky top-0 z-10">
          <div className="flex items-center space-x-2.5">
            <div className="p-2 rounded-xl bg-blue-100 text-blue-700">
              <Database className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                {editingOpportunity ? 'Edit Centralized Opportunity' : 'Add Opportunity Data'}
              </h3>
              <p className="text-[11px] text-slate-500">
                Directly add or update internship, scholarship, job career, upskilling, or academic listings
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="sm:col-span-2">
              <label className="block font-bold text-slate-700 mb-1">Opportunity Title *</label>
              <input
                type="text"
                required
                placeholder="e.g. Full-Stack Engineering Internship 2027"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2 text-xs focus:outline-none focus:bg-white focus:border-blue-500"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">Organization / Provider *</label>
              <input
                type="text"
                required
                placeholder="e.g. Wing Bank, Chevening, CADT"
                value={organization}
                onChange={(e) => setOrganization(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2 text-xs focus:outline-none focus:bg-white focus:border-blue-500"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">Category *</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as OpportunityCategory)}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-semibold focus:outline-none focus:bg-white focus:border-blue-500"
              >
                <option value="job">Job / Career</option>
                <option value="internship">Internship</option>
                <option value="scholarship">Scholarship</option>
                <option value="upskilling">Upskilling / Bootcamp</option>
                <option value="school_work">School Work / Research</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block font-bold text-slate-700 mb-1">Location Scope</label>
              <select
                value={locationType}
                onChange={(e) => setLocationType(e.target.value as LocationType)}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-semibold focus:outline-none focus:bg-white focus:border-blue-500"
              >
                <option value="local">Local (Cambodia)</option>
                <option value="international">International</option>
              </select>
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">
                {locationType === 'local' ? 'Province / City' : 'Country'}
              </label>
              {locationType === 'local' ? (
                <input
                  type="text"
                  value={provinceCity}
                  onChange={(e) => setProvinceCity(e.target.value)}
                  placeholder="Phnom Penh"
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs focus:outline-none focus:bg-white focus:border-blue-500"
                />
              ) : (
                <input
                  type="text"
                  value={country}
                  onChange={(e) => setCountry(e.target.value)}
                  placeholder="Japan, UK, Australia..."
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs focus:outline-none focus:bg-white focus:border-blue-500"
                />
              )}
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">Work Format</label>
              <select
                value={workFormat}
                onChange={(e) => setWorkFormat(e.target.value as WorkFormat)}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-semibold focus:outline-none focus:bg-white focus:border-blue-500"
              >
                <option value="on_site">On-Site</option>
                <option value="hybrid">Hybrid</option>
                <option value="remote">Remote</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block font-bold text-slate-700 mb-1">Salary / Funding</label>
              <input
                type="text"
                placeholder="e.g. Fully Funded / $500 mo"
                value={salaryOrFunding}
                onChange={(e) => setSalaryOrFunding(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs focus:outline-none focus:bg-white focus:border-blue-500"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">Field of Study</label>
              <input
                type="text"
                placeholder="e.g. IT, Business, Engineering"
                value={fieldOfStudy}
                onChange={(e) => setFieldOfStudy(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs focus:outline-none focus:bg-white focus:border-blue-500"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">Application Deadline</label>
              <input
                type="date"
                value={deadline}
                onChange={(e) => setDeadline(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs focus:outline-none focus:bg-white focus:border-blue-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-slate-700 mb-1">Source Platform Name</label>
              <input
                type="text"
                placeholder="e.g. Facebook, Telegram, CamHR"
                value={sourceName}
                onChange={(e) => setSourceName(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs focus:outline-none focus:bg-white focus:border-blue-500"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">Source / Application URL</label>
              <input
                type="url"
                placeholder="https://..."
                value={sourceUrl}
                onChange={(e) => setSourceUrl(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs focus:outline-none focus:bg-white focus:border-blue-500"
              />
            </div>
          </div>

          <div>
            <label className="block font-bold text-slate-700 mb-1">Required Skills (comma-separated)</label>
            <input
              type="text"
              placeholder="Python, Next.js, SQL, English"
              value={skills}
              onChange={(e) => setSkills(e.target.value)}
              className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs focus:outline-none focus:bg-white focus:border-blue-500"
            />
          </div>

          <div>
            <label className="block font-bold text-slate-700 mb-1">Description *</label>
            <textarea
              required
              rows={3}
              placeholder="Summarize responsibilities, benefits, and program scope..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs focus:outline-none focus:bg-white focus:border-blue-500"
            />
          </div>

          <div>
            <label className="block font-bold text-slate-700 mb-1">Requirements & Eligibility</label>
            <textarea
              rows={2}
              placeholder="Education level, GPA, language requirements..."
              value={requirements}
              onChange={(e) => setRequirements(e.target.value)}
              className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs focus:outline-none focus:bg-white focus:border-blue-500"
            />
          </div>

          <div className="flex flex-wrap items-center gap-6 pt-1">
            <label className="flex items-center space-x-2 cursor-pointer">
              <input
                type="checkbox"
                checked={isVerified}
                onChange={(e) => setIsVerified(e.target.checked)}
                className="rounded border-slate-300 text-emerald-600 focus:ring-0 h-4 w-4"
              />
              <span className="font-semibold text-slate-700">Mark as Verified Listing</span>
            </label>

            <label className="flex items-center space-x-2 cursor-pointer">
              <input
                type="checkbox"
                checked={visaSponsorship}
                onChange={(e) => setVisaSponsorship(e.target.checked)}
                className="rounded border-slate-300 text-blue-600 focus:ring-0 h-4 w-4"
              />
              <span className="font-semibold text-slate-700">Includes Visa Sponsorship</span>
            </label>
          </div>

          <div className="pt-4 border-t border-slate-100 flex items-center justify-between">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold rounded-xl text-slate-600 hover:bg-slate-100"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2.5 text-xs font-bold rounded-xl bg-blue-600 hover:bg-blue-700 text-white flex items-center space-x-1.5 shadow-sm disabled:opacity-50"
            >
              {editingOpportunity ? <Save className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
              <span>{saving ? 'Saving...' : editingOpportunity ? 'Save Changes' : 'Add to Catalog'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
