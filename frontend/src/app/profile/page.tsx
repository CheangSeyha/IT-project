'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { toast } from 'sonner';
import {
  Sparkles,
  Bell,
  Plus,
  X,
  Save,
  ArrowLeft,
  ExternalLink,
  Award,
  Lock,
} from 'lucide-react';
import { User, Opportunity } from '@/types';
import {
  getStoredUser,
  updateUserProfile,
  fetchAllOpportunities,
  canGetMatchScores,
} from '@/services/api';
import { MatchBadge } from '@/components/MatchBadge';
import { Navbar } from '@/components/Navbar';
import { AlertSettingsModal } from '@/components/AlertSettingsModal';
import { RoleGuard } from '@/components/RoleGuard';
import { useLanguage, roleLabel, categoryLabel } from '@/lib/i18n';

export default function ProfilePage() {
  const [authChecked, setAuthChecked] = useState(false);
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [fullName, setFullName] = useState('');
  const [fieldOfStudy, setFieldOfStudy] = useState('');
  const [educationLevel, setEducationLevel] = useState('');
  const [skillsList, setSkillsList] = useState<string[]>([]);
  const [newSkillInput, setNewSkillInput] = useState('');
  const [showAlertModal, setShowAlertModal] = useState(false);
  const [saving, setSaving] = useState(false);
  const [allOpportunities, setAllOpportunities] = useState<Opportunity[]>([]);
  const { t, language } = useLanguage();

  useEffect(() => {
    const user = getStoredUser();
    setAuthChecked(true);
    if (user) {
      setCurrentUser(user);
      setFullName(user.full_name || '');
      if (user.field_of_study) setFieldOfStudy(user.field_of_study);
      if (user.education_level) setEducationLevel(user.education_level);
      if (user.skills) {
        setSkillsList(user.skills.split(',').map(s => s.trim()).filter(Boolean));
      }
    }

    fetchAllOpportunities().then(res => {
      if (res && res.items) {
        setAllOpportunities(res.items);
      }
    }).catch(() => {});
  }, []);

  const handleAddSkill = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newSkillInput.trim();
    if (trimmed && !skillsList.includes(trimmed)) {
      setSkillsList(prev => [...prev, trimmed]);
      setNewSkillInput('');
    }
  };

  const handleRemoveSkill = (skill: string) => {
    setSkillsList(prev => prev.filter(s => s !== skill));
  };

  const handleSaveProfile = async () => {
    setSaving(true);
    try {
      const updated = await updateUserProfile({
        full_name: fullName,
        field_of_study: fieldOfStudy,
        education_level: educationLevel,
        skills: skillsList.join(', '),
      });
      setCurrentUser(updated);
      // Scores are computed by the server from the saved profile, so reload them.
      fetchAllOpportunities().then(res => setAllOpportunities(res.items)).catch(() => {});
      toast.success(t('Skill profile updated successfully', 'បានធ្វើបច្ចុប្បន្នភាពប្រវត្តិរូបជំនាញដោយជោគជ័យ'), {
        description: t('New skills will now automatically calculate your opportunity match score.', 'ជំនាញថ្មីនឹងត្រូវបានប្រើដើម្បីគណនាពិន្ទុត្រូវគ្នាដោយស្វ័យប្រវត្ត។'),
      });
    } catch {
      toast.error(t('Failed to update profile', 'មិនអាចធ្វើបច្ចុប្បន្នភាពប្រវត្តិរូបបានទេ'));
    } finally {
      setSaving(false);
    }
  };

  // Real scores from the server (same as the catalogue). Only students with a saved profile get them.
  const isApplicant = currentUser?.role === 'student' || currentUser?.role === 'public';
  const canMatch = canGetMatchScores(currentUser);
  const matchedOpps = canMatch
    ? allOpportunities
        .filter(opp => (opp.match_score ?? 0) > 0)
        .sort((a, b) => (b.match_score ?? 0) - (a.match_score ?? 0))
        .slice(0, 3)
    : [];
  const noMatchMessage = !isApplicant
    ? t('Match scores are for student accounts.', 'ពិន្ទុត្រូវគ្នាសម្រាប់តែគណនីសិស្សប៉ុណ្ណោះ។')
    : !canMatch
    ? t(
        'Add your skills, field of study or education level, then save, to see your best matches.',
        'បន្ថែមជំនាញ ជំនាញសិក្សា ឬកម្រិតសិក្សា រួចរក្សាទុក ដើម្បីមើលឱកាសដែលត្រូវនឹងអ្នកបំផុត។'
      )
    : t('No listings match your profile yet. Try adding more skills.', 'មិនទាន់មានឱកាសត្រូវនឹងប្រវត្តិរូបរបស់អ្នកទេ។ សាកល្បងបន្ថែមជំនាញទៀត។');

  if (!authChecked) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <div className="w-7 h-7 rounded-full border-2 border-blue-600 border-t-transparent animate-spin" />
      </div>
    );
  }

  if (!currentUser) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col font-sans text-slate-900">
        <Navbar />
        <div className="flex-1 flex items-center justify-center p-4">
          <div className="max-w-md w-full bg-white rounded-3xl border border-slate-200 shadow-xl p-8 text-center space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-blue-50 text-blue-600 border border-blue-200 flex items-center justify-center mx-auto">
              <Lock className="w-5 h-5" />
            </div>
            <h1 className="text-lg font-black text-slate-900">Sign In to View Your Profile</h1>
            <p className="text-xs text-slate-500 leading-relaxed">
              Sign in or register an account to manage your skills, academic focus, and personalized opportunity match alerts.
            </p>
            <div className="flex gap-2 pt-2">
              <Link
                href="/login?redirect=/profile"
                className="flex-1 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold"
              >
                Sign In
              </Link>
              <Link
                href="/"
                className="flex-1 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold"
              >
                Back to Catalog
              </Link>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col font-sans text-slate-900">
      <Navbar />

      <main className="max-w-5xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-8 space-y-6 flex-1">
        {/* Back Link & Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-center space-x-3">
            <Link
              href="/"
              className="p-2 rounded-xl bg-white border border-slate-200 text-slate-500 hover:text-slate-900 shadow-2xs hover:bg-slate-50 transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
            </Link>
            <div>
              <div className="flex items-center space-x-2">
                <h1 className="text-xl font-black text-slate-900 tracking-tight">
                  {isApplicant
                    ? t('Student Skill Profile & Preferences', 'ប្រវត្តិរូបជំនាញ & ចំណូលចិត្តរបស់សិស្ស')
                    : t('My Profile & Preferences', 'ប្រវត្តិរូប & ចំណូលចិត្តរបស់ខ្ញុំ')}
                </h1>
                <span className="px-2 py-0.5 rounded-full bg-blue-100 text-blue-800 text-[0.7rem] font-bold uppercase">
                  {roleLabel(currentUser?.role || 'student', language)}
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                {t('Configure your verified technical skills, academic focus, and notification alerts for automated matching.', 'កំណត់ជំនាញបច្ចេកទេស ជំនាញសិក្សា និងការជូនដំណឹង សម្រាប់ការផ្គូផ្គងដោយស្វ័យប្រវត្ត។')}
              </p>
            </div>
          </div>

          <button
            onClick={() => setShowAlertModal(true)}
            className="px-4 py-2 bg-white hover:bg-slate-50 text-slate-800 rounded-xl text-xs font-bold border border-slate-200 shadow-2xs flex items-center space-x-2 transition-colors self-start sm:self-auto"
          >
            <Bell className="w-3.5 h-3.5 text-blue-600" />
            <span>{t('Configure Match Alerts', 'កំណត់ការជូនដំណឹង')}</span>
          </button>
        </div>

        {/* Profile Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left Column: Skill Configuration */}
          <div className="lg:col-span-2 space-y-6">
            <div className="bg-white rounded-3xl border border-slate-200/90 p-6 shadow-2xs space-y-5">
              <div className="flex items-center space-x-2 border-b border-slate-100 pb-3">
                <Sparkles className="w-4 h-4 text-blue-600" />
                <h2 className="text-sm font-bold text-slate-900">{t('Academic & Skill Attributes', 'ព័ត៌មានសិក្សា & ជំនាញ')}</h2>
              </div>

              <div className="space-y-4 text-xs">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">{t('Full Name', 'ឈ្មោះពេញ')}</label>
                  <input
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2 text-xs focus:outline-none focus:border-blue-500 focus:bg-white transition-colors"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">{t('Field of Study', 'ជំនាញសិក្សា')}</label>
                    <select
                      value={fieldOfStudy}
                      onChange={(e) => setFieldOfStudy(e.target.value)}
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-blue-500 focus:bg-white transition-colors"
                    >
                      <option value="Computer Science & Engineering">{t('Computer Science & Engineering', 'វិទ្យាសាស្ត្រកុំព្យូទ័រ & វិស្វកម្ម')}</option>
                      <option value="Information Technology">{t('Information Technology', 'បច្ចេកវិទ្យាព័ត៌មាន')}</option>
                      <option value="Software Engineering">{t('Software Engineering', 'វិស្វកម្មសូហ្វវែរ')}</option>
                      <option value="Data Science & AI">{t('Data Science & AI', 'វិទ្យាសាស្ត្រទិន្នន័យ & AI')}</option>
                      <option value="Telecommunication & Networking">{t('Telecommunication & Networking', 'ទូរគមនាគមន៍ & បណ្តាញ')}</option>
                      <option value="Business Information Systems">{t('Business Information Systems', 'ប្រព័ន្ធព័ត៌មានអាជីវកម្ម')}</option>
                    </select>
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 mb-1">{t('Education Level', 'កម្រិតសិក្សា')}</label>
                    <select
                      value={educationLevel}
                      onChange={(e) => setEducationLevel(e.target.value)}
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-blue-500 focus:bg-white transition-colors"
                    >
                      <option value="Bachelor Year 1">{t('Bachelor Year 1', 'បរិញ្ញាបត្រ ឆ្នាំទី១')}</option>
                      <option value="Bachelor Year 2">{t('Bachelor Year 2', 'បរិញ្ញាបត្រ ឆ្នាំទី២')}</option>
                      <option value="Bachelor Year 3">{t('Bachelor Year 3', 'បរិញ្ញាបត្រ ឆ្នាំទី៣')}</option>
                      <option value="Bachelor Year 4">{t('Bachelor Year 4 (Graduating)', 'បរិញ្ញាបត្រ ឆ្នាំទី៤ (ជិតបញ្ចប់)')}</option>
                      <option value="Master's Candidate">{t("Master's Candidate", 'បេក្ខជនអនុបណ្ឌិត')}</option>
                      <option value="Doctorate">{t('Doctorate / Ph.D.', 'បណ្ឌិត / Ph.D.')}</option>
                    </select>
                  </div>
                </div>

                {/* Skills Manager */}
                <div>
                  <label className="block font-bold text-slate-700 mb-1.5">
                    {t('Technical Skills & Keywords (used for automatic matching)', 'ជំនាញបច្ចេកទេស & ពាក្យគន្លឹះ (ប្រើសម្រាប់ការផ្គូផ្គងស្វ័យប្រវត្ត)')}
                  </label>
                  <form onSubmit={handleAddSkill} className="flex gap-2 mb-3">
                    <input
                      type="text"
                      placeholder={t('e.g. Docker, Next.js, Figma, CyberSecurity...', 'ឧ. Docker, Next.js, Figma, CyberSecurity...')}
                      value={newSkillInput}
                      onChange={(e) => setNewSkillInput(e.target.value)}
                      className="flex-1 bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2 text-xs focus:outline-none focus:border-blue-500 focus:bg-white transition-colors"
                    />
                    <button
                      type="submit"
                      className="px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold flex items-center space-x-1 shadow-2xs transition-colors"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>{t('Add', 'បន្ថែម')}</span>
                    </button>
                  </form>

                  <div className="flex flex-wrap gap-2 pt-1">
                    {skillsList.map((skill) => (
                      <span
                        key={skill}
                        className="inline-flex items-center space-x-1.5 px-3 py-1 rounded-xl bg-blue-50 text-blue-800 border border-blue-200/80 text-xs font-semibold shadow-2xs"
                      >
                        <span>{skill}</span>
                        <button
                          type="button"
                          onClick={() => handleRemoveSkill(skill)}
                          className="hover:text-rose-600 transition-colors"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                    {skillsList.length === 0 && (
                      <p className="text-xs text-slate-400 italic">{t('No skills added yet. Add key technical skills above.', 'មិនទាន់មានជំនាញនៅឡើយទេ។ សូមបន្ថែមជំនាញបច្ចេកទេសខាងលើ។')}</p>
                    )}
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-100 flex justify-end">
                  <button
                    onClick={handleSaveProfile}
                    disabled={saving}
                    className="px-5 py-2.5 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white rounded-xl text-xs font-bold shadow-md shadow-blue-500/20 flex items-center space-x-1.5 transition-all"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>{saving ? t('Saving...', 'កំពុងរក្សាទុក...') : t('Save Profile Changes', 'រក្សាទុកការកែប្រែប្រវត្តិរូប')}</span>
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Right Column: Dynamic Match Recommendations */}
          <div className="space-y-6">
            <div className="bg-white rounded-3xl border border-slate-200/90 p-5 shadow-2xs space-y-4">
              <div className="flex items-center justify-between gap-3 border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2 min-w-0">
                  <Award className="w-4 h-4 text-emerald-600 shrink-0" />
                  <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider leading-snug">{t('Top Matched Postings', 'ឱកាសដែលត្រូវគ្នាបំផុត')}</h3>
                </div>
                {canMatch && (
                  <span className="shrink-0 whitespace-nowrap text-[0.7rem] font-bold px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800">
                    {t('Live Match', 'ផ្គូផ្គងផ្ទាល់')}
                  </span>
                )}
              </div>

              <div className="space-y-3">
                {matchedOpps.length === 0 && (
                  <p className="text-xs text-slate-500 leading-relaxed py-4 px-1 text-center">{noMatchMessage}</p>
                )}
                {matchedOpps.map((opp) => (
                  <div
                    key={opp.id}
                    className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80 hover:bg-blue-50/40 transition-colors space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[0.7rem] font-extrabold uppercase text-slate-500">{categoryLabel(opp.category, language)}</span>
                      <MatchBadge score={opp.match_score} language={language} />
                    </div>
                    <h4 className="text-xs font-bold text-slate-900 line-clamp-1">{opp.title}</h4>
                    <p className="text-[0.75rem] text-slate-500">{opp.organization}</p>
                    <Link
                      href={`/opportunities/${opp.id}`}
                      className="inline-flex items-center space-x-1 text-[0.75rem] font-bold text-blue-600 hover:text-blue-800 pt-1"
                    >
                      <span>{t('View details', 'មើលលម្អិត')}</span>
                      <ExternalLink className="w-3 h-3" />
                    </Link>
                  </div>
                ))}
              </div>

              <Link
                href="/"
                className="block text-center py-2 text-xs font-bold text-slate-600 hover:text-blue-600 bg-slate-100 hover:bg-slate-200/80 rounded-xl transition-colors"
              >
                {t('Explore All Matching Listings →', 'មើលឱកាសដែលត្រូវគ្នាទាំងអស់ →')}
              </Link>
            </div>
          </div>
        </div>
      </main>

      <AlertSettingsModal
        isOpen={showAlertModal}
        onClose={() => setShowAlertModal(false)}
      />
    </div>
  );
}

// Any signed-in user. The API enforces the same rule; this keeps others off a page that can't load for them.
export default function ProfilePage() {
  return (
    <RoleGuard>
      <ProfileContent />
    </RoleGuard>
  );
}
