'use client';

import React, { useEffect, useState } from 'react';
import { ScraperParser, ScraperSourceInput } from '@/types';
import { X, Server, Plus } from 'lucide-react';
import { useLanguage } from '@/lib/i18n';
import { DEFAULT_INTERVAL, SCHEDULE_INTERVALS, type ScheduleMode } from '@/lib/schedule';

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
  const [category, setCategory] = useState('job');
  const [locationType, setLocationType] = useState('local');
  const [scheduleMode, setScheduleMode] = useState<ScheduleMode>('scheduled');
  const [scheduleInterval, setScheduleInterval] = useState(DEFAULT_INTERVAL);
  const [parser, setParser] = useState<ScraperParser>('auto');
  const [detailLinkPattern, setDetailLinkPattern] = useState('');
  const [maxItems, setMaxItems] = useState(20);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const { t, language } = useLanguage();

  useEffect(() => {
    if (!isOpen) return;
    setName('');
    setTargetUrl('');
    setCategory('job');
    setLocationType('local');
    setScheduleMode('scheduled');
    setScheduleInterval(DEFAULT_INTERVAL);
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
        schedule_mode: scheduleMode,
        parser,
        detail_link_pattern: parser === 'rss' ? null : detailLinkPattern.trim() || null,
        max_items: maxItems,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('Could not save this source.', 'មិនអាចរក្សាទុកប្រភពនេះបានទេ។'));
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
              <h3 className="text-sm font-bold text-gray-900">{t('Add New Crawler Source', 'បន្ថែមប្រភពប្រមូលទិន្នន័យថ្មី')}</h3>
              <p className="text-[0.75rem] text-gray-500">{t('A feed or job page the crawler reads on a schedule or when you ask', 'Feed ឬទំព័រការងារដែលម៉ាស៊ីនប្រមូលអានតាមកាលវិភាគ ឬពេលអ្នកស្នើ')}</p>
            </div>
          </div>
          <button onClick={onClose} className="p-1 rounded-lg text-gray-400 hover:text-gray-700" aria-label={t('Close', 'បិទ')}>
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 text-xs">
          <div>
            <label htmlFor="src-name" className="block font-bold text-gray-700 mb-1">{t('Source Name *', 'ឈ្មោះប្រភព *')}</label>
            <input id="src-name" type="text" required placeholder={t('e.g. Ministry Scholarships Board', 'ឧ. ក្រុមប្រឹក្សាអាហារូបករណ៍ក្រសួង')}
              value={name} onChange={(e) => setName(e.target.value)} className={inputClass} />
          </div>

          <div>
            <label htmlFor="src-url" className="block font-bold text-gray-700 mb-1">{t('Feed or Listing Page URL *', 'URL នៃ Feed ឬទំព័របញ្ជី *')}</label>
            <input id="src-url" type="url" required placeholder="https://example.org/feed/"
              value={targetUrl} onChange={(e) => setTargetUrl(e.target.value)} className={inputClass} />
          </div>

          <div>
            <label htmlFor="src-parser" className="block font-bold text-gray-700 mb-1">{t('How to read it', 'របៀបអាន')}</label>
            <select id="src-parser" value={parser} onChange={(e) => setParser(e.target.value as ScraperParser)} className={inputClass}>
              <option value="auto">{t('Detect automatically', 'រកឃើញដោយស្វ័យប្រវត្ត')}</option>
              <option value="rss">{t('RSS / Atom feed', 'RSS / Atom feed')}</option>
              <option value="jsonld">{t('Job pages (schema.org JobPosting)', 'ទំព័រការងារ (schema.org JobPosting)')}</option>
            </select>
            <p className="text-[0.75rem] text-gray-500 mt-1">{PARSER_HELP[parser][language]}</p>
          </div>

          {parser !== 'rss' && (
            <div>
              <label htmlFor="src-pattern" className="block font-bold text-gray-700 mb-1">{t('Detail link pattern (optional)', 'លំនាំតំណលម្អិត (ស្រេចចិត្ត)')}</label>
              <input id="src-pattern" type="text" placeholder="^/job/[^/]+/\d+$" value={detailLinkPattern}
                onChange={(e) => setDetailLinkPattern(e.target.value)} className={`${inputClass} font-mono`} />
              <p className="text-[0.75rem] text-gray-500 mt-1">
                {t('Regular expression for links on the listing page that lead to individual job pages.', 'Regular expression សម្រាប់តំណនៅលើទំព័របញ្ជីដែលនាំទៅកាន់ទំព័រការងារនីមួយៗ។')}
              </p>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="src-category" className="block font-bold text-gray-700 mb-1">{t('Default category', 'ប្រភេទលំនាំដើម')}</label>
              <select id="src-category" value={category} onChange={(e) => setCategory(e.target.value)} className={inputClass}>
                <option value="job">{t('Jobs', 'ការងារ')}</option>
                <option value="internship">{t('Internships', 'កម្មសិក្សា')}</option>
                <option value="scholarship">{t('Scholarships', 'អាហារូបករណ៍')}</option>
                <option value="upskilling">{t('Upskilling', 'វគ្គបណ្តុះបណ្តាល')}</option>
                <option value="school_work">{t('School work', 'កិច្ចការសាលា')}</option>
              </select>
            </div>
            <div>
              <label htmlFor="src-scope" className="block font-bold text-gray-700 mb-1">{t('Default scope', 'វិសាលភាពលំនាំដើម')}</label>
              <select id="src-scope" value={locationType} onChange={(e) => setLocationType(e.target.value)} className={inputClass}>
                <option value="local">{t('Local (Cambodia)', 'ក្នុងស្រុក (កម្ពុជា)')}</option>
                <option value="international">{t('International (Overseas)', 'អន្តរជាតិ (ក្រៅប្រទេស)')}</option>
              </select>
            </div>
          </div>

          <fieldset>
            <legend className="block font-bold text-gray-700 mb-1">{t('When to retrieve', 'ពេលទាញយក')}</legend>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {([
                ['scheduled', t('Automatically on a schedule', 'ដោយស្វ័យប្រវត្តតាមកាលវិភាគ')],
                ['manual', t('Only when I click Retrieve', 'តែពេលខ្ញុំចុច ទាញយក')],
              ] as const).map(([value, label]) => (
                <label
                  key={value}
                  className={`flex items-center gap-2 px-3 py-2 rounded-xl border cursor-pointer ${
                    scheduleMode === value ? 'border-purple-500 bg-purple-50 text-purple-900' : 'border-gray-200'
                  }`}
                >
                  <input
                    type="radio"
                    name="src-mode"
                    value={value}
                    checked={scheduleMode === value}
                    onChange={() => setScheduleMode(value)}
                    className="accent-purple-600"
                  />
                  <span className="font-semibold">{label}</span>
                </label>
              ))}
            </div>
          </fieldset>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {scheduleMode === 'scheduled' && (
              <div>
                <label htmlFor="src-schedule" className="block font-bold text-gray-700 mb-1">{t('How often', 'ញឹកញាប់ប៉ុណ្ណា')}</label>
                <select id="src-schedule" value={scheduleInterval} onChange={(e) => setScheduleInterval(e.target.value)} className={inputClass}>
                  {SCHEDULE_INTERVALS.map(i => (
                    <option key={i.value} value={i.value}>{language === 'km' ? i.km : i.en}</option>
                  ))}
                </select>
              </div>
            )}
            <div>
              <label htmlFor="src-max" className="block font-bold text-gray-700 mb-1">{t('Max items per run', 'ចំនួនអតិបរមាក្នុងមួយដំណើរការ')}</label>
              <input id="src-max" type="number" min={1} max={100} value={maxItems}
                onChange={(e) => setMaxItems(Number(e.target.value))} className={inputClass} />
            </div>
          </div>

          <div className="p-3 bg-amber-50/70 border border-amber-200/70 rounded-xl text-[0.75rem] text-amber-900 leading-relaxed">
            <strong>{t('Compliance:', 'ការអនុលោម៖')}</strong>{' '}
            {t("the crawler checks the site's", 'ម៉ាស៊ីនប្រមូលពិនិត្យ')} <code>robots.txt</code>{' '}
            {t(
              "before every run and waits at least 2 seconds between requests to the same site. Check the site's terms of use allow reuse.",
              'របស់គេហទំព័រមុនរាល់ដំណើរការ ហើយរង់ចាំយ៉ាងតិច ២ វិនាទីរវាងសំណើទៅគេហទំព័រដដែល។ សូមពិនិត្យថាលក្ខខណ្ឌប្រើប្រាស់របស់គេហទំព័រអនុញ្ញាតឱ្យប្រើឡើងវិញ។'
            )}
          </div>

          {error && (
            <p role="alert" className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 font-semibold">
              {error}
            </p>
          )}

          <div className="pt-4 border-t border-gray-100 flex items-center justify-between">
            <button type="button" onClick={onClose} className="px-4 py-2 text-xs font-semibold rounded-xl text-gray-600 hover:bg-gray-100">
              {t('Cancel', 'បោះបង់')}
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 text-xs font-semibold rounded-xl bg-purple-600 text-white hover:bg-purple-700 flex items-center space-x-1.5 shadow-md disabled:opacity-60"
            >
              <Plus className="w-4 h-4 text-white" />
              <span>{saving ? t('Saving…', 'កំពុងរក្សាទុក…') : t('Add Source', 'បន្ថែមប្រភព')}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
