'use client';

import React, { useEffect, useState } from 'react';
import { ScraperParser, ScraperSourceInput } from '@/types';
import { X, Server, Plus } from 'lucide-react';
import { useLanguage } from '@/lib/i18n';

interface AddSourceModalProps {
  isOpen: boolean;
  onClose: () => void;
  /** Saves the source; throw to keep the modal open and show the reason. */
  onAddSource: (source: ScraperSourceInput) => Promise<void>;
}

const PARSER_HELP: Record<ScraperParser, { en: string; km: string }> = {
  auto: {
    en: 'Reads an RSS/Atom feed if the URL is one, otherwise schema.org JobPosting data on the page.',
    km: 'អាន RSS/Atom feed ប្រសិនបើ URL ជា feed បើមិនដូច្នោះទេ អានទិន្នន័យ schema.org JobPosting នៅលើទំព័រ។',
  },
  rss: {
    en: 'The URL is an RSS or Atom feed (most WordPress sites have one at /feed/).',
    km: 'URL ជា RSS ឬ Atom feed (គេហទំព័រ WordPress ភាគច្រើនមាននៅ /feed/)។',
  },
  jsonld: {
    en: 'Pages carry schema.org JobPosting data (what Google Jobs reads). Add a link pattern to follow detail pages.',
    km: 'ទំព័រមានទិន្នន័យ schema.org JobPosting (ដែល Google Jobs អាន)។ បន្ថែមលំនាំតំណដើម្បីតាមទំព័រលម្អិត។',
  },
};

const inputClass = 'w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-purple-500';

export const AddSourceModal: React.FC<AddSourceModalProps> = ({ isOpen, onClose, onAddSource }) => {
  const [name, setName] = useState('');
  const [targetUrl, setTargetUrl] = useState('');
  const [sourceType, setSourceType] = useState('social_media');
  const [platformName, setPlatformName] = useState('Facebook');
  const [category, setCategory] = useState('internship');
  const [locationType, setLocationType] = useState('local');
  const [scheduleInterval, setScheduleInterval] = useState('Every 6 hours');
  const [description, setDescription] = useState('');
  const [success, setSuccess] = useState(false);

  if (!isOpen) return null;

  const handleSourceTypeChange = (val: string) => {
    setSourceType(val);
    if (val === 'social_media') setPlatformName('Facebook');
    else if (val === 'job_platform') setPlatformName('CamHR');
    else if (val === 'scholarship_portal') setPlatformName('Chevening UK');
    else if (val === 'university') setPlatformName('CADT');
    else if (val === 'government') setPlatformName('MoEYS Cambodia');
    else setPlatformName('Web Portal');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const newSrc: ScraperSource = {
      id: Date.now(),
      name,
      target_url: targetUrl,
      source_type: sourceType,
      platform_name: platformName,
      category,
      location_type: locationType,
      schedule_interval: scheduleInterval,
      description: description || undefined,
      last_run_at: undefined,
      status: 'active',
      items_scraped_total: 0,
      successRate: 100.0,
    };

    onAddSource(newSrc);
    setSuccess(true);
    setTimeout(() => {
      setSuccess(false);
      setName('');
      setTargetUrl('');
      setDescription('');
      onClose();
    }, 600);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
      <div className="bg-white rounded-3xl max-w-lg w-full shadow-2xl border border-slate-200/80 overflow-hidden max-h-[90vh] overflow-y-auto">
        <div className="p-5 border-b border-slate-100 flex items-center justify-between bg-slate-50/80 sticky top-0 z-10">
          <div className="flex items-center space-x-2.5">
            <div className="p-2 rounded-xl bg-blue-100 text-blue-700">
              <Server className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900">Register Centralized Source</h3>
              <p className="text-[11px] text-slate-500">
                Add a social media channel, job platform, scholarship gateway, or university feed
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

        <form onSubmit={handleSubmit} className="p-5 space-y-4 text-xs">
          <div>
            <label className="block font-bold text-slate-700 mb-1">Source / Channel Name *</label>
            <input
              type="text"
              required
              placeholder="e.g. Cambodia Tech Internships Telegram, Jobify Cambodia"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2 text-xs focus:outline-none focus:bg-white focus:border-blue-500"
            />
          </div>

          <div>
            <label className="block font-bold text-slate-700 mb-1">Source URL / Page / Feed *</label>
            <input
              type="url"
              required
              placeholder="https://t.me/... or https://facebook.com/... or https://jobify.works/jobs"
              value={targetUrl}
              onChange={(e) => setTargetUrl(e.target.value)}
              className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2 text-xs focus:outline-none focus:bg-white focus:border-blue-500"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-slate-700 mb-1">Source Type</label>
              <select
                value={sourceType}
                onChange={(e) => handleSourceTypeChange(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-semibold focus:outline-none focus:bg-white focus:border-blue-500"
              >
                <option value="social_media">Social Media (FB, TG, LinkedIn)</option>
                <option value="job_platform">Job / Career Platform</option>
                <option value="scholarship_portal">Scholarship Portal</option>
                <option value="university">University / Center</option>
                <option value="government">Government / Embassy</option>
                <option value="web_rss">Web / RSS Feed</option>
              </select>
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">Platform Name</label>
              <input
                type="text"
                required
                placeholder="e.g. Facebook, Telegram, CamHR"
                value={platformName}
                onChange={(e) => setPlatformName(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs focus:outline-none focus:bg-white focus:border-blue-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-slate-700 mb-1">Primary Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-semibold focus:outline-none focus:bg-white focus:border-blue-500"
              >
                <option value="job">Job / Career</option>
                <option value="internship">Internship</option>
                <option value="scholarship">Scholarship</option>
                <option value="upskilling">Upskilling / Bootcamp</option>
                <option value="school_work">School Work / Research</option>
              </select>
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">Geographic Scope</label>
              <select
                value={locationType}
                onChange={(e) => setLocationType(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-semibold focus:outline-none focus:bg-white focus:border-blue-500"
              >
                <option value="local">Local (Cambodia)</option>
                <option value="international">International (Overseas)</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block font-bold text-slate-700 mb-1">Sync / Retrieval Schedule</label>
            <select
              value={scheduleInterval}
              onChange={(e) => setScheduleInterval(e.target.value)}
              className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-semibold focus:outline-none focus:bg-white focus:border-blue-500"
            >
              <option value="Manual Only">Manual Retrieval Only</option>
              <option value="Every 3 hours">Every 3 hours</option>
              <option value="Every 6 hours">Every 6 hours</option>
              <option value="Daily">Daily (Every 24 hours)</option>
              <option value="Weekly">Weekly</option>
            </select>
          </div>

          <div>
            <label className="block font-bold text-slate-700 mb-1">Research Notes / Description</label>
            <textarea
              rows={2}
              placeholder="What opportunities does this source cover?"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2 text-xs focus:outline-none focus:bg-white focus:border-blue-500"
            />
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
              className="px-5 py-2 text-xs font-bold rounded-xl bg-blue-600 text-white hover:bg-blue-700 flex items-center space-x-1.5 shadow-sm"
            >
              {success ? (
                <>
                  <Check className="w-4 h-4 text-white" />
                  <span>Source Added!</span>
                </>
              ) : (
                <>
                  <Plus className="w-4 h-4 text-white" />
                  <span>Save Centralized Source</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
