'use client';

import React, { useState } from 'react';
import { FilterState, WorkFormat, Language } from '@/types';
import { HIGH_MATCH_THRESHOLD } from '@/services/api';
import { CustomSelect, SelectOption } from '@/components/CustomSelect';
import {
  Filter,
  RotateCcw,
  MapPin,
  Globe,
  Clock,
  Plane,
  ShieldCheck,
  Sparkles,
  ChevronDown,
  Layers,
  Cpu,
  Code2,
  BrainCircuit,
  Shield,
  Briefcase,
  Megaphone,
  GraduationCap,
} from 'lucide-react';

interface FilterSidebarProps {
  filters: FilterState;
  setFilters: React.Dispatch<React.SetStateAction<FilterState>>;
  onReset: () => void;
  language?: Language;
  /** Signed-in student/applicant with a profile, so match scores exist. */
  canMatch?: boolean;
  /** Inside the filter modal: no card frame and no header (the modal has its title and a Clear all button);
   *  sections sit in two columns on wider screens. */
  embedded?: boolean;
}

export const FilterSidebar: React.FC<FilterSidebarProps> = ({
  filters,
  setFilters,
  onReset,
  language = 'en',
  canMatch = false,
  embedded = false,
}) => {
  const [collapsedSections, setCollapsedSections] = useState<Record<string, boolean>>({});

  const toggleSection = (id: string) => {
    setCollapsedSections(prev => ({
      ...prev,
      [id]: !prev[id],
    }));
  };

  // Count active non-default filters
  const activeFilterCount = [
    filters.locationType !== 'all',
    Boolean(filters.fieldOfStudy),
    Boolean(filters.educationLevel),
    Boolean(filters.provinceCity),
    Boolean(filters.country),
    filters.workFormat !== 'all',
    filters.visaSponsorshipOnly,
    filters.closingSoonOnly,
    filters.verifiedOnly,
    filters.highMatchOnly,
  ].filter(Boolean).length;

  const fieldOptions: SelectOption[] = [
    { value: '', label: language === 'km' ? 'គ្រប់ជំនាញទាំងអស់' : 'All Fields & Disciplines', icon: <Layers className="w-3.5 h-3.5" /> },
    { value: 'Information Technology', label: language === 'km' ? 'បច្ចេកវិទ្យាព័ត៌មាន & CS' : 'Information Technology & CS', icon: <Cpu className="w-3.5 h-3.5" /> },
    { value: 'Software Engineering', label: language === 'km' ? 'វិស្វកម្មសូហ្វវែរ' : 'Software Engineering', icon: <Code2 className="w-3.5 h-3.5" /> },
    { value: 'Data Science', label: language === 'km' ? 'វិទ្យាសាស្ត្រទិន្នន័យ & AI' : 'Data Science & AI', icon: <BrainCircuit className="w-3.5 h-3.5" /> },
    { value: 'Cybersecurity', label: language === 'km' ? 'សន្តិសុខសាយប័រ & បណ្តាញ' : 'Cybersecurity & Networking', icon: <Shield className="w-3.5 h-3.5" /> },
    { value: 'Business', label: language === 'km' ? 'ពាណិជ្ជកម្ម & ការគ្រប់គ្រង' : 'Business & Management', icon: <Briefcase className="w-3.5 h-3.5" /> },
    { value: 'Communications', label: language === 'km' ? 'ប្រព័ន្ធផ្សព្វផ្សាយ & ទំនាក់ទំនង' : 'Media & Communications', icon: <Megaphone className="w-3.5 h-3.5" /> },
  ];

  const educationOptions: SelectOption[] = [
    { value: '', label: language === 'km' ? 'គ្រប់កម្រិតសិក្សា' : 'Any Education Level', icon: <GraduationCap className="w-3.5 h-3.5" /> },
    { value: 'Undergraduate', label: language === 'km' ? 'និស្សិតថ្នាក់បរិញ្ញាបត្រ' : 'Undergraduate Student', icon: <GraduationCap className="w-3.5 h-3.5" /> },
    { value: "Bachelor's Degree", label: language === 'km' ? 'បញ្ចប់ថ្នាក់បរិញ្ញាបត្រ' : "Bachelor's Degree Holder", icon: <GraduationCap className="w-3.5 h-3.5" /> },
    { value: 'Postgraduate', label: language === 'km' ? 'ថ្នាក់ក្រោយឧត្តម / អនុបណ្ឌិត / បណ្ឌិត' : "Postgraduate / Master's / PhD", icon: <GraduationCap className="w-3.5 h-3.5" /> },
    { value: 'High School', label: language === 'km' ? 'មធ្យមសិក្សា / វិជ្ជាជីវៈ' : 'High School / Vocational', icon: <GraduationCap className="w-3.5 h-3.5" /> },
  ];

  const provinceOptions: SelectOption[] = [
    { value: '', label: language === 'km' ? 'គ្រប់ខេត្ត-រាជធានី / ទូទាំងប្រទេស' : 'All Provinces / Nationwide', icon: <MapPin className="w-3.5 h-3.5" /> },
    { value: 'Phnom Penh', label: language === 'km' ? 'រាជធានីភ្នំពេញ' : 'Phnom Penh', icon: <MapPin className="w-3.5 h-3.5" /> },
    { value: 'Siem Reap', label: language === 'km' ? 'ខេត្តសៀមរាប' : 'Siem Reap', icon: <MapPin className="w-3.5 h-3.5" /> },
    { value: 'Battambang', label: language === 'km' ? 'ខេត្តបាត់ដំបង' : 'Battambang', icon: <MapPin className="w-3.5 h-3.5" /> },
    { value: 'Sihanoukville', label: language === 'km' ? 'ខេត្តព្រះសីហនុ' : 'Preah Sihanouk', icon: <MapPin className="w-3.5 h-3.5" /> },
    { value: 'Kampot', label: language === 'km' ? 'ខេត្តកំពត' : 'Kampot', icon: <MapPin className="w-3.5 h-3.5" /> },
  ];

  const countryOptions: SelectOption[] = [
    { value: '', label: language === 'km' ? 'គ្រប់ប្រទេសទាំងអស់' : 'Any Country', icon: <Globe className="w-3.5 h-3.5" /> },
    { value: 'United Kingdom', label: language === 'km' ? 'ចក្រភពអង់គ្លេស (Chevening)' : 'United Kingdom (Chevening)', icon: <Plane className="w-3.5 h-3.5" /> },
    { value: 'Japan', label: language === 'km' ? 'ប្រទេសជប៉ុន (MEXT)' : 'Japan (MEXT)', icon: <Plane className="w-3.5 h-3.5" /> },
    { value: 'Australia', label: language === 'km' ? 'ប្រទេសអូស្ត្រាលី (Awards)' : 'Australia (Awards)', icon: <Plane className="w-3.5 h-3.5" /> },
    { value: 'Singapore', label: language === 'km' ? 'ប្រទេសសិង្ហបុរី (Grab / Tech)' : 'Singapore (Grab / Tech)', icon: <Plane className="w-3.5 h-3.5" /> },
    { value: 'Remote', label: language === 'km' ? 'ពីចម្ងាយ / តំបន់អន្តរជាតិ' : 'Remote / Global Regional', icon: <Globe className="w-3.5 h-3.5" /> },
  ];

  return (
    <aside
      className={
        embedded
          ? 'w-full grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-6 items-start'
          : 'w-full lg:w-72 bg-surface rounded-2xl border border-line p-5 space-y-6 shrink-0'
      }
    >
      {/* Sidebar Header */}
      {!embedded && (
      <div className="flex items-center justify-between pb-4 border-b border-line">
        <div className="flex items-center gap-2 text-ink font-semibold text-base">
          <Filter className="w-4 h-4 text-muted" />
          <span>{language === 'km' ? 'តម្រង' : 'Filters'}</span>
          {activeFilterCount > 0 && (
            <span className="text-[0.7rem] font-bold px-1.5 py-0.2 rounded-full bg-blue-100 text-blue-800 border border-blue-200">
              {activeFilterCount}
            </span>
          )}
        </div>
        <button
          onClick={onReset}
          className="text-xs text-slate-500 hover:text-blue-600 hover:bg-blue-50 px-2.5 py-1.5 -mr-2 rounded-lg flex items-center gap-1.5 font-semibold transition-colors"
        >
          <RotateCcw className="w-3 h-3" />
          <span>{language === 'km' ? 'កំណត់ឡើងវិញ' : 'Reset'}</span>
        </button>
      </div>
      )}

      {/* Scope: Local vs Overseas */}
      <div>
        <div
          onClick={() => toggleSection('scope')}
          className="flex items-center justify-between text-sm font-semibold text-ink normal-case mb-3 cursor-pointer select-none"
        >
          <span>{language === 'km' ? 'វិសាលភាពទីតាំង' : 'Location Scope'}</span>
          <ChevronDown
            className={`w-3.5 h-3.5 text-slate-400 transition-transform ${collapsedSections['scope'] ? '-rotate-90' : ''}`}
          />
        </div>

        {!collapsedSections['scope'] && (
          <div className="grid grid-cols-3 gap-1.5 bg-neutral-100 p-1 rounded-lg text-sm font-medium">
            <button
              onClick={() => setFilters(prev => ({ ...prev, locationType: 'all' }))}
              className={`py-2 px-1 rounded-xl text-center whitespace-nowrap transition-all ${
                filters.locationType === 'all'
                  ? 'bg-white text-slate-900 shadow-xs border border-slate-200/80'
                  : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              {language === 'km' ? 'ទាំងអស់' : 'All'}
            </button>
            <button
              onClick={() => setFilters(prev => ({ ...prev, locationType: 'local' }))}
              className={`py-2 px-1 rounded-xl text-center whitespace-nowrap transition-all inline-flex items-center justify-center gap-1 ${
                filters.locationType === 'local'
                  ? 'bg-white text-blue-700 shadow-xs border border-blue-200/60 font-bold'
                  : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              <MapPin className="w-3 h-3 text-blue-600" />
              <span>{language === 'km' ? 'ក្នុងស្រុក' : 'Local'}</span>
            </button>
            <button
              onClick={() => setFilters(prev => ({ ...prev, locationType: 'international' }))}
              className={`py-2 px-1 rounded-xl text-center whitespace-nowrap transition-all inline-flex items-center justify-center gap-1 ${
                filters.locationType === 'international'
                  ? 'bg-white text-indigo-700 shadow-xs border border-indigo-200/60 font-bold'
                  : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              <Globe className="w-3 h-3 text-indigo-600" />
              <span>{language === 'km' ? 'ក្រៅប្រទេស' : 'Overseas'}</span>
            </button>
          </div>
        )}
      </div>

      {/* High Profile Match Quick Toggle Card */}
      <div
        className={`bg-blue-50 p-4 rounded-2xl border border-blue-200/70 shadow-xs transition-all ${
          canMatch ? 'hover:border-blue-300' : 'opacity-60'
        }`}
      >
        <label className={`flex items-center justify-between gap-3 select-none ${canMatch ? 'cursor-pointer' : 'cursor-not-allowed'}`}>
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-blue-600/10 flex items-center justify-center text-blue-600 shrink-0">
              <Sparkles className="w-3.5 h-3.5" />
            </div>
            <div>
              <span className="text-xs font-bold text-slate-900 block">
                {language === 'km' ? 'ត្រូវគ្នានឹងជំនាញខ្ពស់' : 'High Profile Match'}
              </span>
              <span className="text-[0.7rem] text-slate-500 block leading-snug mt-0.5">
                {canMatch
                  ? language === 'km'
                    ? `${HIGH_MATCH_THRESHOLD}%+ ត្រូវនឹងប្រវត្តិរូបរបស់អ្នក`
                    : `${HIGH_MATCH_THRESHOLD}%+ match with your profile`
                  : language === 'km'
                  ? 'ចូលគណនីជាសិស្ស ហើយបំពេញប្រវត្តិរូប'
                  : 'Sign in as a student with a profile'}
              </span>
            </div>
          </div>
          <input
            type="checkbox"
            checked={canMatch && filters.highMatchOnly}
            disabled={!canMatch}
            aria-label={language === 'km' ? 'តែឱកាសដែលត្រូវគ្នាខ្ពស់' : 'High profile match only'}
            onChange={(e) => setFilters(prev => ({ ...prev, highMatchOnly: e.target.checked }))}
            className="rounded text-blue-600 focus:ring-blue-500 h-4 w-4 border-slate-300 cursor-pointer disabled:cursor-not-allowed"
          />
        </label>
      </div>

      {/* Field of Study Filter */}
      <div>
        <label
          htmlFor="filter-field-of-study"
          className="block text-sm font-semibold text-ink normal-case mb-2.5"
        >
          {language === 'km' ? 'ជំនាញសិក្សា / វិស័យ' : 'Field of Study / Domain'}
        </label>
        <CustomSelect
          id="filter-field-of-study"
          value={filters.fieldOfStudy}
          onChange={(val) => setFilters(prev => ({ ...prev, fieldOfStudy: val }))}
          options={fieldOptions}
          variant="default"
          clearable
          clearLabel={language === 'km' ? 'សម្អាតជំនាញសិក្សា' : 'Clear field of study'}
          ariaLabel={language === 'km' ? 'ជំនាញសិក្សា / វិស័យ' : 'Field of Study / Domain'}
        />
      </div>

      {/* Education Level */}
      <div>
        <label
          htmlFor="filter-education-level"
          className="block text-sm font-semibold text-ink normal-case mb-2.5"
        >
          {language === 'km' ? 'កម្រិតសិក្សាគោលដៅ' : 'Target Education Level'}
        </label>
        <CustomSelect
          id="filter-education-level"
          value={filters.educationLevel}
          onChange={(val) => setFilters(prev => ({ ...prev, educationLevel: val }))}
          options={educationOptions}
          variant="default"
          clearable
          clearLabel={language === 'km' ? 'សម្អាតកម្រិតសិក្សា' : 'Clear education level'}
          ariaLabel={language === 'km' ? 'កម្រិតសិក្សាគោលដៅ' : 'Target Education Level'}
        />
      </div>

      {/* Local Cambodia Filters (If local or all) */}
      {(filters.locationType === 'local' || filters.locationType === 'all') && (
        <div className="bg-neutral-50 p-4 rounded-xl border border-line space-y-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-ink">
            <MapPin className="w-3.5 h-3.5 text-blue-600" />
            <span>{language === 'km' ? 'ខេត្ត / រាជធានីនៅកម្ពុជា' : 'Cambodia Province / City'}</span>
          </div>

          <CustomSelect
            id="filter-province-city"
            value={filters.provinceCity}
            onChange={(val) => setFilters(prev => ({ ...prev, provinceCity: val }))}
            options={provinceOptions}
            variant="blue"
            clearable
            clearLabel={language === 'km' ? 'សម្អាតខេត្ត-រាជធានី' : 'Clear province'}
            ariaLabel={language === 'km' ? 'ខេត្ត / រាជធានីនៅកម្ពុជា' : 'Cambodia Province / City'}
          />
        </div>
      )}

      {/* International Filters (If international or all) */}
      {(filters.locationType === 'international' || filters.locationType === 'all') && (
        <div className="bg-neutral-50 p-4 rounded-xl border border-line space-y-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-ink">
            <Plane className="w-3.5 h-3.5 text-indigo-600" />
            <span>{language === 'km' ? 'ប្រទេសម្ចាស់ផ្ទះ & ទិដ្ឋាការ' : 'Overseas Host & Visa'}</span>
          </div>

          <CustomSelect
            id="filter-country"
            value={filters.country}
            onChange={(val) => setFilters(prev => ({ ...prev, country: val }))}
            options={countryOptions}
            variant="indigo"
            clearable
            clearLabel={language === 'km' ? 'សម្អាតប្រទេសម្ចាស់ផ្ទះ' : 'Clear country'}
            ariaLabel={language === 'km' ? 'ប្រទេសម្ចាស់ផ្ទះ & ទិដ្ឋាការ' : 'Overseas Host & Visa'}
          />

          <label className="flex items-center gap-2.5 cursor-pointer pt-0.5 select-none">
            <input
              type="checkbox"
              checked={filters.visaSponsorshipOnly}
              onChange={(e) => setFilters(prev => ({ ...prev, visaSponsorshipOnly: e.target.checked }))}
              className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 h-3.5 w-3.5"
            />
            <span className="text-xs text-slate-700 font-semibold">
              {language === 'km' ? 'រាប់បញ្ចូលការធានាទិដ្ឋាការ (Visa)' : 'Visa Sponsorship Included'}
            </span>
          </label>
        </div>
      )}

      {/* Work / Program Format */}
      <div>
        <label className="block text-sm font-semibold text-ink normal-case mb-2.5">
          {language === 'km' ? 'ទម្រង់បំពេញការងារ' : 'Delivery Format'}
        </label>
        <div className="space-y-1">
          {[
            { id: 'all', label: language === 'km' ? 'គ្រប់ទម្រង់' : 'All Formats' },
            { id: 'on_site', label: language === 'km' ? 'នៅកន្លែងផ្ទាល់ (On-Site)' : 'On-Site / In-Person' },
            { id: 'hybrid', label: language === 'km' ? 'ចម្រុះ (Hybrid)' : 'Hybrid' },
            { id: 'remote', label: language === 'km' ? 'ពីចម្ងាយ ១០០% (Remote)' : '100% Remote' },
          ].map((item) => (
            <label
              key={item.id}
              className={`flex items-center gap-3 text-xs px-3 py-2.5 rounded-xl cursor-pointer transition-colors ${
                filters.workFormat === item.id ? 'bg-blue-50/70 text-blue-900 font-semibold' : 'text-slate-600 hover:bg-slate-50'
              }`}
            >
              <input
                type="radio"
                name="workFormat"
                checked={filters.workFormat === item.id}
                onChange={() => setFilters(prev => ({ ...prev, workFormat: item.id as WorkFormat | 'all' }))}
                className="text-blue-600 focus:ring-blue-500 h-3.5 w-3.5"
              />
              <span>{item.label}</span>
            </label>
          ))}
        </div>
      </div>

      {/* Special Quick Toggles */}
      <div className="pt-5 border-t border-slate-100 space-y-3.5">
        <label className="flex items-center gap-3 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={filters.closingSoonOnly}
            onChange={(e) => setFilters(prev => ({ ...prev, closingSoonOnly: e.target.checked }))}
            className="rounded border-slate-300 text-amber-600 focus:ring-amber-500 h-4 w-4"
          />
          <div className="flex items-center gap-2 text-xs text-slate-700">
            <Clock className="w-3.5 h-3.5 text-amber-500" />
            <span className="font-semibold">
              {language === 'km' ? 'ជិតផុតកំណត់ (< ១៤ ថ្ងៃ)' : 'Closing Soon (< 14 days)'}
            </span>
          </div>
        </label>

        <label className="flex items-center gap-3 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={filters.verifiedOnly}
            onChange={(e) => setFilters(prev => ({ ...prev, verifiedOnly: e.target.checked }))}
            className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500 h-4 w-4"
          />
          <div className="flex items-center gap-2 text-xs text-slate-700">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
            <span className="font-semibold">
              {language === 'km' ? 'ឱកាសបានផ្ទៀងផ្ទាត់ផ្លូវការ' : 'Verified Listings Only'}
            </span>
          </div>
        </label>
      </div>
    </aside>
  );
};
