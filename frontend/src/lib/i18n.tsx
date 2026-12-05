'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Language } from '@/types';
import { getStoredLanguage, saveStoredLanguage } from '@/services/api';

interface LanguageContextValue {
  language: Language;
  setLanguage: (lang: Language) => void;
}

// Without a provider (e.g. in component tests) everything renders in English.
const LanguageContext = createContext<LanguageContextValue>({
  language: 'en',
  setLanguage: () => {},
});

function applyToDocument(lang: Language) {
  if (typeof document !== 'undefined') document.documentElement.lang = lang;
}

/**
 * One language for the whole app. The choice is remembered in localStorage and set on <html lang>,
 * so every page, modal and toast follows the toggle (and the Khmer typography rules in globals.css apply).
 */
export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [language, setLanguageState] = useState<Language>('en');

  useEffect(() => {
    const saved = getStoredLanguage();
    setLanguageState(saved);
    applyToDocument(saved);
  }, []);

  const setLanguage = useCallback((lang: Language) => {
    setLanguageState(lang);
    saveStoredLanguage(lang);
    applyToDocument(lang);
  }, []);

  const value = useMemo(() => ({ language, setLanguage }), [language, setLanguage]);
  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

/** `t('English', 'ខ្មែរ')` returns the text for the current language. */
export function useLanguage() {
  const { language, setLanguage } = useContext(LanguageContext);
  const t = useCallback((en: string, km: string) => (language === 'km' ? km : en), [language]);
  const toggleLanguage = useCallback(() => setLanguage(language === 'en' ? 'km' : 'en'), [language, setLanguage]);
  return { language, setLanguage, toggleLanguage, t, isKm: language === 'km' };
}

/** Display name of an opportunity category. */
export function categoryLabel(category: string, language: Language): string {
  const km: Record<string, string> = {
    job: 'ការងារ',
    internship: 'កម្មសិក្សា',
    scholarship: 'អាហារូបករណ៍',
    upskilling: 'វគ្គបណ្តុះបណ្តាល',
    school_work: 'កិច្ចការសាលា',
  };
  const en: Record<string, string> = {
    job: 'Job',
    internship: 'Internship',
    scholarship: 'Scholarship',
    upskilling: 'Upskilling',
    school_work: 'School Work',
  };
  return (language === 'km' ? km[category] : en[category]) ?? category.replace('_', ' ');
}

export function workFormatLabel(format: string, language: Language): string {
  if (language === 'km') {
    return format === 'on_site' ? 'នៅកន្លែងផ្ទាល់' : format === 'hybrid' ? 'ចម្រុះ' : format === 'remote' ? 'ពីចម្ងាយ' : format;
  }
  return format === 'on_site' ? 'On-site' : format === 'hybrid' ? 'Hybrid' : format === 'remote' ? 'Remote' : format;
}

export function roleLabel(role: string, language: Language): string {
  const km: Record<string, string> = {
    public: 'សាធារណៈ',
    student: 'សិស្ស',
    teacher: 'គ្រូបង្រៀន',
    staff: 'បុគ្គលិក',
    admin: 'អ្នកគ្រប់គ្រង',
  };
  const en: Record<string, string> = {
    public: 'Public',
    student: 'Student',
    teacher: 'Teacher',
    staff: 'Staff',
    admin: 'Admin',
  };
  return (language === 'km' ? km[role] : en[role]) ?? role;
}

export function statusLabel(status: string, language: Language): string {
  const km: Record<string, string> = {
    saved: 'បានរក្សាទុក',
    preparing: 'កំពុងរៀបចំ',
    applied: 'បានដាក់ពាក្យ',
    interviewing: 'សម្ភាសន៍',
    offered: 'ទទួលបានការផ្តល់ជូន',
    rejected: 'បានបដិសេធ',
  };
  const en: Record<string, string> = {
    saved: 'Saved',
    preparing: 'Preparing',
    applied: 'Applied',
    interviewing: 'Interviewing',
    offered: 'Offered',
    rejected: 'Rejected',
  };
  return (language === 'km' ? km[status] : en[status]) ?? status;
}

/** Locale for toLocaleDateString / toLocaleString. */
export function dateLocale(language: Language): string {
  return language === 'km' ? 'km-KH' : 'en-US';
}
