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
  getStoredToken,
  saveAuthSession,
  updateUserProfile,
  fetchOpportunities,
} from '@/services/api';
import { Navbar } from '@/components/Navbar';
import { CustomSelect } from '@/components/CustomSelect';
import { AlertSettingsModal } from '@/components/AlertSettingsModal';
import { RoleGuard } from '@/components/RoleGuard';
import { CvUploadCard } from '@/components/CvUploadCard';

function ProfileContent() {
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

    fetchOpportunities().then(res => {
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

  // CV skill suggestions are for the people who get match scores (students and public users).
  const isApplicant = currentUser?.role === 'student' || currentUser?.role === 'public';

  // The CV card changed the user (new CV, removed CV, or skills added from it).
  const handleCvUserChange = (user: User) => {
    setCurrentUser(user);
    setSkillsList((user.skills ?? '').split(',').map(s => s.trim()).filter(Boolean));
    const token = getStoredToken();
    if (token) saveAuthSession(token, user);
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
      toast.success('Skill profile updated successfully', {
        description: 'New skills will now automatically calculate your opportunity match score.',
      });
    } catch {
      toast.error('Failed to update profile');
    } finally {
      setSaving(false);
    }
  };

  // Matched opportunities calculation from real backend opportunities
  const matchedOpps = allOpportunities
    .map(opp => {
      const oppSkills = (opp.skills || '').toLowerCase();
      const matchedCount = skillsList.filter(s => oppSkills.includes(s.toLowerCase())).length;
      const score = Math.min(100, Math.max(60, 60 + matchedCount * 12));
      return { ...opp, dynamicMatchScore: score };
    })
    .sort((a, b) => b.dynamicMatchScore - a.dynamicMatchScore)
    .slice(0, 3);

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
            <div className="flex flex-col sm:flex-row gap-2 pt-2">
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
              className="p-2 rounded-xl bg-white border border-slate-200 text-slate-500 hover:text-slate-900 shadow-2xs hover:bg-slate-50 transition-colors shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
            </Link>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl font-black text-slate-900 tracking-tight">Student Skill Profile & Preferences</h1>
                <span className="px-2 py-0.5 rounded-full bg-blue-100 text-blue-800 text-[10px] font-bold uppercase shrink-0">
                  {currentUser?.role || 'Student'}
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Configure your verified technical skills, academic focus, and notification alerts for automated matching.
              </p>
            </div>
          </div>

          <button
            onClick={() => setShowAlertModal(true)}
            className="w-full sm:w-auto px-4 py-2 bg-white hover:bg-slate-50 text-slate-800 rounded-xl text-xs font-bold border border-slate-200 shadow-2xs flex items-center justify-center space-x-2 transition-colors self-start sm:self-auto"
          >
            <Bell className="w-3.5 h-3.5 text-blue-600" />
            <span>Configure Match Alerts</span>
          </button>
        </div>

        {/* Profile Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left Column: Skill Configuration */}
          <div className="lg:col-span-2 space-y-6">
            <div className="bg-white rounded-3xl border border-slate-200/90 p-4 sm:p-6 shadow-2xs space-y-5">
              <div className="flex items-center space-x-2 border-b border-slate-100 pb-3">
                <Sparkles className="w-4 h-4 text-blue-600" />
                <h2 className="text-sm font-bold text-slate-900">Academic & Skill Attributes</h2>
              </div>

              <div className="space-y-4 text-xs">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Full Name</label>
                  <input
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2 text-xs focus:outline-none focus:border-blue-500 focus:bg-white transition-colors"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Field of Study</label>
                    <CustomSelect
                      value={fieldOfStudy}
                      onChange={setFieldOfStudy}
                      ariaLabel="Field of Study"
                      options={[
                        { value: 'Computer Science & Engineering', label: 'Computer Science & Engineering' },
                        { value: 'Information Technology', label: 'Information Technology' },
                        { value: 'Software Engineering', label: 'Software Engineering' },
                        { value: 'Data Science & AI', label: 'Data Science & AI' },
                        { value: 'Telecommunication & Networking', label: 'Telecommunication & Networking' },
                        { value: 'Business Information Systems', label: 'Business Information Systems' },
                      ]}
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Education Level</label>
                    <CustomSelect
                      value={educationLevel}
                      onChange={setEducationLevel}
                      ariaLabel="Education Level"
                      options={[
                        { value: 'Bachelor Year 1', label: 'Bachelor Year 1' },
                        { value: 'Bachelor Year 2', label: 'Bachelor Year 2' },
                        { value: 'Bachelor Year 3', label: 'Bachelor Year 3' },
                        { value: 'Bachelor Year 4', label: 'Bachelor Year 4 (Graduating)' },
                        { value: "Master's Candidate", label: "Master's Candidate" },
                        { value: 'Doctorate', label: 'Doctorate / Ph.D.' },
                      ]}
                    />
                  </div>
                </div>

                {/* Skills Manager */}
                <div>
                  <label className="block font-bold text-slate-700 mb-1.5">
                    Technical Skills & Keywords (used for automatic matching)
                  </label>
                  <form onSubmit={handleAddSkill} className="flex flex-col sm:flex-row gap-2 mb-3">
                    <input
                      type="text"
                      placeholder="e.g. Docker, Next.js, Figma, CyberSecurity..."
                      value={newSkillInput}
                      onChange={(e) => setNewSkillInput(e.target.value)}
                      className="flex-1 min-w-0 bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2 text-xs focus:outline-none focus:border-blue-500 focus:bg-white transition-colors"
                    />
                    <button
                      type="submit"
                      className="px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold flex items-center justify-center space-x-1 shadow-2xs transition-colors shrink-0"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add</span>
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
                      <p className="text-xs text-slate-400 italic">No skills added yet. Add key technical skills above.</p>
                    )}
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-100 flex justify-end">
                  <button
                    onClick={handleSaveProfile}
                    disabled={saving}
                    className="w-full sm:w-auto px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold shadow-md flex items-center justify-center space-x-1.5 transition-all"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>{saving ? 'Saving...' : 'Save Profile Changes'}</span>
                  </button>
                </div>
              </div>
            </div>

            {currentUser && isApplicant && (
              <CvUploadCard user={{ ...currentUser, skills: skillsList.join(', ') }} onUserChange={handleCvUserChange} />
            )}
          </div>

          {/* Right Column: Dynamic Match Recommendations */}
          <div className="space-y-6">
            <div className="bg-white rounded-3xl border border-slate-200/90 p-5 shadow-2xs space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                <div className="flex items-center space-x-2">
                  <Award className="w-4 h-4 text-emerald-600" />
                  <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider">Top Matched Postings</h3>
                </div>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                  Live Match
                </span>
              </div>

              <div className="space-y-3">
                {matchedOpps.map((opp) => (
                  <div
                    key={opp.id}
                    className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80 hover:bg-blue-50/40 transition-colors space-y-1.5"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-extrabold uppercase text-slate-500">{opp.category}</span>
                      <span className="text-[11px] font-extrabold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200/80">
                        {opp.dynamicMatchScore}% Match
                      </span>
                    </div>
                    <h4 className="text-xs font-bold text-slate-900 line-clamp-1">{opp.title}</h4>
                    <p className="text-[11px] text-slate-500">{opp.organization}</p>
                    <Link
                      href={`/opportunities/${opp.id}`}
                      className="inline-flex items-center space-x-1 text-[11px] font-bold text-blue-600 hover:text-blue-800 pt-1"
                    >
                      <span>View details</span>
                      <ExternalLink className="w-2.5 h-2.5" />
                    </Link>
                  </div>
                ))}
              </div>

              <Link
                href="/"
                className="block text-center py-2 text-xs font-bold text-slate-600 hover:text-blue-600 bg-slate-100 hover:bg-slate-200/80 rounded-xl transition-colors"
              >
                Explore All Matching Listings →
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

export default function ProfilePage() {
  return (
    <RoleGuard>
      <ProfileContent />
    </RoleGuard>
  );
}
