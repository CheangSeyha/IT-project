'use client';

import React, { useState } from 'react';
import {
  Opportunity,
  OpportunityCategory,
  LocationType,
  WorkFormat,
  ManualRetrieveResponse,
} from '@/types';
import { retrieveSourceManually, createOpportunity } from '@/services/api';
import { X, Radar, Sparkles, CheckCircle2, AlertTriangle, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';

interface ManualRetrieveModalProps {
  isOpen: boolean;
  onClose: () => void;
  onPublished: (opp: Opportunity) => void;
}

export const ManualRetrieveModal: React.FC<ManualRetrieveModalProps> = ({
  isOpen,
  onClose,
  onPublished,
}) => {
  const [targetUrl, setTargetUrl] = useState('');
  const [sourceType, setSourceType] = useState('social_media');
  const [platformName, setPlatformName] = useState('Facebook');
  const [categoryHint, setCategoryHint] = useState('auto');
  const [locationType, setLocationType] = useState<LocationType>('local');
  const [rawContent, setRawContent] = useState('');
  const [retrieving, setRetrieving] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [preview, setPreview] = useState<ManualRetrieveResponse | null>(null);

  // Editable draft fields once extracted
  const [draftTitle, setDraftTitle] = useState('');
  const [draftOrg, setDraftOrg] = useState('');
  const [draftCategory, setDraftCategory] = useState<OpportunityCategory>('internship');
  const [draftLocationType, setDraftLocationType] = useState<LocationType>('local');
  const [draftCountry, setDraftCountry] = useState('Cambodia');
  const [draftCity, setDraftCity] = useState('Phnom Penh');
  const [draftFormat, setDraftFormat] = useState<WorkFormat>('on_site');
  const [draftSkills, setDraftSkills] = useState('');
  const [draftFunding, setDraftFunding] = useState('');
  const [draftDesc, setDraftDesc] = useState('');

  if (!isOpen) return null;

  const handleRetrieve = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetUrl.trim()) {
      toast.error('Please enter a source URL');
      return;
    }

    setRetrieving(true);
    try {
      const res = await retrieveSourceManually({
        target_url: targetUrl.trim(),
        source_type: sourceType,
        platform_name: platformName,
        category: categoryHint,
        location_type: locationType,
        raw_content: rawContent.trim() || undefined,
        auto_publish: false,
      });
      setPreview(res);
      setDraftTitle(res.extracted.title);
      setDraftOrg(res.extracted.organization);
      setDraftCategory(res.extracted.category);
      setDraftLocationType(res.extracted.location_type);
      setDraftCountry(res.extracted.country);
      setDraftCity(res.extracted.province_city || '');
      setDraftFormat(res.extracted.work_format);
      setDraftSkills(res.extracted.skills || '');
      setDraftFunding(res.extracted.salary_or_funding || '');
      setDraftDesc(res.extracted.description);
      toast.success('Source metadata retrieved', { description: res.message });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to retrieve source');
    } finally {
      setRetrieving(false);
    }
  };

  const handlePublish = async () => {
    if (!draftTitle.trim() || !draftDesc.trim()) {
      toast.error('Title and description are required');
      return;
    }
    setPublishing(true);
    try {
      const created = await createOpportunity({
        title: draftTitle.trim(),
        organization: draftOrg.trim() || platformName,
        category: draftCategory,
        location_type: draftLocationType,
        country: draftLocationType === 'local' ? 'Cambodia' : draftCountry || 'International',
        province_city: draftCity.trim() || undefined,
        work_format: draftFormat,
        skills: draftSkills.trim() || undefined,
        salary_or_funding: draftFunding.trim() || undefined,
        description: draftDesc.trim(),
        source_url: targetUrl.trim(),
        source_name: preview?.extracted.source_name || `${platformName} Manual Retrieve`,
        is_verified: true,
        deadline: new Date(Date.now() + 30 * 86400000).toISOString(),
      });
      toast.success('Centralized & published to OpportunityHub catalog');
      onPublished(created);
      setPreview(null);
      setTargetUrl('');
      setRawContent('');
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to publish opportunity');
    } finally {
      setPublishing(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
      <div className="bg-white rounded-3xl max-w-2xl w-full max-h-[90vh] overflow-y-auto shadow-2xl border border-slate-200/80">
        <div className="p-5 border-b border-slate-100 flex items-center justify-between bg-slate-50/90 sticky top-0 z-10">
          <div className="flex items-center space-x-2.5">
            <div className="p-2 rounded-xl bg-indigo-100 text-indigo-700">
              <Radar className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900">Retrieve Source Manually</h3>
              <p className="text-[11px] text-slate-500">
                Fetch and centralize postings from Social Media (Facebook, Telegram, LinkedIn) or Web Platforms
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

        <div className="p-6 space-y-5 text-xs">
          {/* Step 1: Source Input */}
          <form onSubmit={handleRetrieve} className="space-y-3.5 bg-slate-50/80 p-4 rounded-2xl border border-slate-200/80">
            <div>
              <label className="block font-bold text-slate-700 mb-1">
                Post / Page / Platform URL *
              </label>
              <input
                type="url"
                required
                placeholder="https://www.facebook.com/... or https://t.me/... or https://camhr.com/..."
                value={targetUrl}
                onChange={(e) => setTargetUrl(e.target.value)}
                className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2 text-xs focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Source Type</label>
                <select
                  value={sourceType}
                  onChange={(e) => setSourceType(e.target.value)}
                  className="w-full bg-white border border-slate-200 rounded-xl px-2.5 py-2 text-xs font-semibold"
                >
                  <option value="social_media">Social Media</option>
                  <option value="job_platform">Job Platform</option>
                  <option value="scholarship_portal">Scholarship Portal</option>
                  <option value="university">University</option>
                  <option value="government">Government / NGO</option>
                </select>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Platform</label>
                <input
                  type="text"
                  value={platformName}
                  onChange={(e) => setPlatformName(e.target.value)}
                  placeholder="Facebook, Telegram..."
                  className="w-full bg-white border border-slate-200 rounded-xl px-2.5 py-2 text-xs"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Category</label>
                <select
                  value={categoryHint}
                  onChange={(e) => setCategoryHint(e.target.value)}
                  className="w-full bg-white border border-slate-200 rounded-xl px-2.5 py-2 text-xs font-semibold"
                >
                  <option value="auto">Auto-Detect</option>
                  <option value="internship">Internship</option>
                  <option value="scholarship">Scholarship</option>
                  <option value="job">Job / Career</option>
                  <option value="upskilling">Upskilling</option>
                  <option value="school_work">School Work</option>
                </select>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Scope</label>
                <select
                  value={locationType}
                  onChange={(e) => setLocationType(e.target.value as LocationType)}
                  className="w-full bg-white border border-slate-200 rounded-xl px-2.5 py-2 text-xs font-semibold"
                >
                  <option value="local">Local (Cambodia)</option>
                  <option value="international">International</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">
                Optional Pasted Caption / Post Text (helpful for private Facebook/Telegram posts)
              </label>
              <textarea
                rows={2}
                placeholder="Paste announcement text or post caption if the social platform requires login..."
                value={rawContent}
                onChange={(e) => setRawContent(e.target.value)}
                className="w-full bg-white border border-slate-200 rounded-xl p-2.5 text-xs focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={retrieving}
                className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold flex items-center space-x-1.5 shadow-sm disabled:opacity-50"
              >
                {retrieving ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                <span>{retrieving ? 'Retrieving Source...' : 'Retrieve & Parse Data'}</span>
              </button>
            </div>
          </form>

          {/* Step 2: Extracted Preview & Centralize */}
          {preview && (
            <div className="space-y-4 border border-slate-200 rounded-2xl p-4">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
                <div className="flex items-center space-x-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  <span className="font-bold text-slate-900">Extracted Opportunity Preview</span>
                </div>
                <div className="flex items-center space-x-2">
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      preview.fetch_status === 'live_extracted'
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        : 'bg-amber-50 text-amber-700 border border-amber-200'
                    }`}
                  >
                    {preview.fetch_status === 'live_extracted' ? 'Live HTML Parsed' : 'Metadata Draft'}
                  </span>
                  {preview.is_duplicate && (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200 inline-flex items-center space-x-1">
                      <AlertTriangle className="w-3 h-3" />
                      <span>Similar Listing Exists</span>
                    </span>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="sm:col-span-2">
                  <label className="block font-bold text-slate-700 mb-1">Normalized Title *</label>
                  <input
                    type="text"
                    value={draftTitle}
                    onChange={(e) => setDraftTitle(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-semibold"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Organization / Host</label>
                  <input
                    type="text"
                    value={draftOrg}
                    onChange={(e) => setDraftOrg(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Category</label>
                  <select
                    value={draftCategory}
                    onChange={(e) => setDraftCategory(e.target.value as OpportunityCategory)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-semibold"
                  >
                    <option value="job">Job / Career</option>
                    <option value="internship">Internship</option>
                    <option value="scholarship">Scholarship</option>
                    <option value="upskilling">Upskilling</option>
                    <option value="school_work">School Work</option>
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Detected Skills</label>
                  <input
                    type="text"
                    value={draftSkills}
                    onChange={(e) => setDraftSkills(e.target.value)}
                    placeholder="Python, SQL, IELTS..."
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Salary / Funding</label>
                  <input
                    type="text"
                    value={draftFunding}
                    onChange={(e) => setDraftFunding(e.target.value)}
                    placeholder="e.g. Fully Funded"
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block font-bold text-slate-700 mb-1">Description *</label>
                  <textarea
                    rows={3}
                    value={draftDesc}
                    onChange={(e) => setDraftDesc(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-xs"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end space-x-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-xl text-slate-600 hover:bg-slate-100 font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handlePublish}
                  disabled={publishing}
                  className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold shadow-sm disabled:opacity-50"
                >
                  {publishing ? 'Centralizing...' : 'Centralize & Publish Listing'}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
