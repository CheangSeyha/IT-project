'use client';

import React, { useEffect, useState } from 'react';
import { ScraperParser, ScraperSourceInput } from '@/types';
import { X, Server, Plus } from 'lucide-react';

interface AddSourceModalProps {
  isOpen: boolean;
  onClose: () => void;
  /** Saves the source; throw to keep the modal open and show the reason. */
  onAddSource: (source: ScraperSourceInput) => Promise<void>;
}

const PARSER_HELP: Record<ScraperParser, string> = {
  auto: 'Reads an RSS/Atom feed if the URL is one, otherwise schema.org JobPosting data on the page.',
  rss: 'The URL is an RSS or Atom feed (most WordPress sites have one at /feed/).',
  jsonld: 'Pages carry schema.org JobPosting data (what Google Jobs reads). Add a link pattern to follow detail pages.',
};

const inputClass = 'w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-purple-500';

export const AddSourceModal: React.FC<AddSourceModalProps> = ({ isOpen, onClose, onAddSource }) => {
  const [name, setName] = useState('');
  const [targetUrl, setTargetUrl] = useState('');
  const [category, setCategory] = useState('job');
  const [locationType, setLocationType] = useState('local');
  const [scheduleInterval, setScheduleInterval] = useState('Every 6 hours');
  const [parser, setParser] = useState<ScraperParser>('auto');
  const [detailLinkPattern, setDetailLinkPattern] = useState('');
  const [maxItems, setMaxItems] = useState(20);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setName('');
    setTargetUrl('');
    setCategory('job');
    setLocationType('local');
    setScheduleInterval('Every 6 hours');
    setParser('auto');
    setDetailLinkPattern('');
    setMaxItems(20);
    setError('');
    setSaving(false);
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      await onAddSource({
        name,
        target_url: targetUrl,
        category,
        location_type: locationType,
        schedule_interval: scheduleInterval,
        parser,
        detail_link_pattern: parser === 'rss' ? null : detailLinkPattern.trim() || null,
        max_items: maxItems,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save this source.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-150">
      <div className="bg-white rounded-3xl max-w-md w-full max-h-[90vh] overflow-y-auto shadow-2xl border border-gray-100">
        <div className="p-5 border-b border-gray-100 flex items-center justify-between bg-purple-50/50">
          <div className="flex items-center space-x-2">
            <div className="p-2 rounded-xl bg-purple-100 text-purple-700">
              <Server className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-gray-900">Add New Crawler Source</h3>
              <p className="text-[11px] text-gray-500">A feed or job page the crawler reads on a schedule</p>
            </div>
          </div>
          <button onClick={onClose} className="p-1 rounded-lg text-gray-400 hover:text-gray-700" aria-label="Close">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 text-xs">
          <div>
            <label htmlFor="src-name" className="block font-bold text-gray-700 mb-1">Source Name *</label>
            <input id="src-name" type="text" required placeholder="e.g. Ministry Scholarships Board"
              value={name} onChange={(e) => setName(e.target.value)} className={inputClass} />
          </div>

          <div>
            <label htmlFor="src-url" className="block font-bold text-gray-700 mb-1">Feed or Listing Page URL *</label>
            <input id="src-url" type="url" required placeholder="https://example.org/feed/"
              value={targetUrl} onChange={(e) => setTargetUrl(e.target.value)} className={inputClass} />
          </div>

          <div>
            <label htmlFor="src-parser" className="block font-bold text-gray-700 mb-1">How to read it</label>
            <select id="src-parser" value={parser} onChange={(e) => setParser(e.target.value as ScraperParser)} className={inputClass}>
              <option value="auto">Detect automatically</option>
              <option value="rss">RSS / Atom feed</option>
              <option value="jsonld">Job pages (schema.org JobPosting)</option>
            </select>
            <p className="text-[11px] text-gray-500 mt-1">{PARSER_HELP[parser]}</p>
          </div>

          {parser !== 'rss' && (
            <div>
              <label htmlFor="src-pattern" className="block font-bold text-gray-700 mb-1">Detail link pattern (optional)</label>
              <input id="src-pattern" type="text" placeholder="^/job/[^/]+/\d+$" value={detailLinkPattern}
                onChange={(e) => setDetailLinkPattern(e.target.value)} className={`${inputClass} font-mono`} />
              <p className="text-[11px] text-gray-500 mt-1">
                Regular expression for links on the listing page that lead to individual job pages.
              </p>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="src-category" className="block font-bold text-gray-700 mb-1">Default category</label>
              <select id="src-category" value={category} onChange={(e) => setCategory(e.target.value)} className={inputClass}>
                <option value="job">Jobs</option>
                <option value="internship">Internships</option>
                <option value="scholarship">Scholarships</option>
                <option value="upskilling">Upskilling</option>
                <option value="school_work">School work</option>
              </select>
            </div>
            <div>
              <label htmlFor="src-scope" className="block font-bold text-gray-700 mb-1">Default scope</label>
              <select id="src-scope" value={locationType} onChange={(e) => setLocationType(e.target.value)} className={inputClass}>
                <option value="local">Local (Cambodia)</option>
                <option value="international">International (Overseas)</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="src-schedule" className="block font-bold text-gray-700 mb-1">Crawl frequency</label>
              <select id="src-schedule" value={scheduleInterval} onChange={(e) => setScheduleInterval(e.target.value)} className={inputClass}>
                <option value="Every 3 hours">Every 3 hours</option>
                <option value="Every 6 hours">Every 6 hours</option>
                <option value="Daily">Daily</option>
                <option value="Weekly">Weekly</option>
                <option value="Manual">Manual only</option>
              </select>
            </div>
            <div>
              <label htmlFor="src-max" className="block font-bold text-gray-700 mb-1">Max items per run</label>
              <input id="src-max" type="number" min={1} max={100} value={maxItems}
                onChange={(e) => setMaxItems(Number(e.target.value))} className={inputClass} />
            </div>
          </div>

          <div className="p-3 bg-amber-50/70 border border-amber-200/70 rounded-xl text-[11px] text-amber-900 leading-relaxed">
            <strong>Compliance:</strong> the crawler checks the site&apos;s <code>robots.txt</code> before every run and waits
            at least 2 seconds between requests to the same site. Check the site&apos;s terms of use allow reuse.
          </div>

          {error && (
            <p role="alert" className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 font-semibold">
              {error}
            </p>
          )}

          <div className="pt-4 border-t border-gray-100 flex items-center justify-between">
            <button type="button" onClick={onClose} className="px-4 py-2 text-xs font-semibold rounded-xl text-gray-600 hover:bg-gray-100">
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 text-xs font-semibold rounded-xl bg-purple-600 text-white hover:bg-purple-700 flex items-center space-x-1.5 shadow-md shadow-purple-600/20 disabled:opacity-60"
            >
              <Plus className="w-4 h-4 text-white" />
              <span>{saving ? 'Saving…' : 'Add Source'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
