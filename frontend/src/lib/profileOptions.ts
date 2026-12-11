import type { Language, User } from '@/types';

/**
 * Education levels, one list for sign-up, onboarding and profile.
 * The values use the words backend/app/services/matching.py recognises
 * ("high school", "vocational", "undergraduate", "bachelor", "master", "phd").
 */
export const EDUCATION_LEVELS: { value: string; en: string; km: string }[] = [
  { value: 'High School / Vocational', en: 'High school or vocational (TVET)', km: 'វិទ្យាល័យ ឬវិជ្ជាជីវៈ (TVET)' },
  { value: 'Undergraduate', en: 'University student (Year 1–4)', km: 'និស្សិតសាកលវិទ្យាល័យ (ឆ្នាំទី១–៤)' },
  { value: "Bachelor's Degree", en: "Bachelor's degree (graduated)", km: 'បញ្ចប់ថ្នាក់បរិញ្ញាបត្រ' },
  { value: "Master's Degree", en: "Master's degree", km: 'ថ្នាក់អនុបណ្ឌិត' },
  { value: 'PhD', en: 'Doctorate (PhD)', km: 'ថ្នាក់បណ្ឌិត (PhD)' },
];

export function educationLabel(value: string | undefined | null, language: Language): string {
  const found = EDUCATION_LEVELS.find(l => l.value === value);
  return found ? (language === 'km' ? found.km : found.en) : value ?? '';
}

/** Suggestions only: field of study is free text (the matcher compares words). */
export const FIELD_SUGGESTIONS = [
  'Computer Science',
  'Information Technology',
  'Software Engineering',
  'Data Science',
  'Cybersecurity',
  'Telecommunications',
  'Business Administration',
  'Finance and Banking',
  'Accounting',
  'Marketing',
  'Media and Communications',
  'International Relations',
  'Economics',
  'Civil Engineering',
  'Architecture',
  'Education',
  'Public Health',
  'Agriculture',
  'Tourism and Hospitality',
  'Law',
];

export const SKILL_SUGGESTIONS = [
  'Python', 'JavaScript', 'TypeScript', 'React', 'SQL', 'Java', 'Excel', 'Data Analysis',
  'Machine Learning', 'Linux', 'Networking', 'Figma', 'Communication', 'English', 'Research', 'Leadership',
];

/** What a student's profile still misses for good match scores (0–100). */
export function profileCompleteness(user: Pick<User, 'field_of_study' | 'education_level' | 'skills'> | null | undefined) {
  const parts = [
    { key: 'field', done: !!user?.field_of_study?.trim(), en: 'Field of study', km: 'ជំនាញសិក្សា' },
    { key: 'education', done: !!user?.education_level?.trim(), en: 'Education level', km: 'កម្រិតសិក្សា' },
    { key: 'skills', done: (user?.skills ?? '').split(',').filter(s => s.trim()).length >= 3, en: 'At least 3 skills', km: 'យ៉ាងហោចណាស់ ៣ ជំនាញ' },
  ];
  const percent = Math.round((parts.filter(p => p.done).length / parts.length) * 100);
  return { percent, parts };
}
