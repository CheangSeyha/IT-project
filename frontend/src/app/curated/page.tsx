'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Opportunity, ApplicationStatus, User } from '@/types';
import { useLanguage, roleLabel } from '@/lib/i18n';
import {
  getStoredUser,
  getStoredLanguage,
  fetchOpportunities,
  fetchTrackedApplications,
  fetchBookmarks,
  updateApplicationTracker,
  toggleBookmarkApi,
} from '@/services/api';
import { Navbar } from '@/components/Navbar';
import { TeacherCurationView } from '@/components/TeacherCurationView';
import { RolePathwaysSection } from '@/components/RolePathwaysSection';
import { OpportunityModal } from '@/components/OpportunityModal';
import { AuthPromptModal } from '@/components/AuthPromptModal';
import { StudentApplyModal } from '@/components/StudentApplyModal';
import { TeacherPostCardModal } from '@/components/TeacherPostCardModal';
import { StaffPostModal } from '@/components/StaffPostModal';
import { Footer } from '@/components/Footer';
import {
  GraduationCap,
  Compass,
  ShieldCheck,
  Users,
  Plus,
  ArrowRight,
  UserCheck,
} from 'lucide-react';

export default function CuratedPage() {
  const router = useRouter();
  const { language, setLanguage, toggleLanguage, t } = useLanguage();
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [opportunities, setOpportunities] = useState<Opportunity[]>([]);
  const [bookmarkIds, setBookmarkIds] = useState<Set<number>>(new Set());
  const [trackers, setTrackers] = useState<Record<number, ApplicationStatus>>({});

  const [selectedOpportunity, setSelectedOpportunity] = useState<Opportunity | null>(null);
  const [targetApplyOpportunity, setTargetApplyOpportunity] = useState<Opportunity | null>(null);
  const [showAuthPrompt, setShowAuthPrompt] = useState(false);
  const [showApplyModal, setShowApplyModal] = useState(false);
  const [showTeacherCardModal, setShowTeacherCardModal] = useState(false);
  const [showStaffPostModal, setShowStaffPostModal] = useState(false);

  useEffect(() => {
    const user = getStoredUser();
    setCurrentUser(user);
    const savedLang = getStoredLanguage();
    setLanguage(savedLang);
    if (typeof document !== 'undefined') {
      document.documentElement.lang = savedLang;
    }

    fetchOpportunities(undefined, { page: 1, pageSize: 50 })
      .then((data) => {
        if (data?.items) setOpportunities(data.items);
      })
      .catch(() => {});

    if (!user) return;

    fetchTrackedApplications()
      .then(({ statuses }) => setTrackers(statuses))
      .catch(() => {});

    fetchBookmarks()
      .then((list) => setBookmarkIds(new Set(list.map((o) => o.id))))
      .catch(() => {});
  }, [setLanguage]);

  const pipelineCount = useMemo(() => {
    const ids = new Set<number>([...Object.keys(trackers).map(Number), ...Array.from(bookmarkIds)]);
    return ids.size;
  }, [trackers, bookmarkIds]);

  const handleToggleBookmark = async (id: number) => {
    const user = currentUser || getStoredUser();
    if (!user) {
      setShowAuthPrompt(true);
      return;
    }
    const flip = (item: Opportunity) =>
      item.id === id ? { ...item, is_bookmarked: !item.is_bookmarked } : item;
    const flipIds = (ids: Set<number>) => {
      const next = new Set(ids);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    };

    setOpportunities((prev) => prev.map(flip));
    setBookmarkIds(flipIds);
    if (selectedOpportunity?.id === id) {
      setSelectedOpportunity((prev) => (prev ? flip(prev) : null));
    }

    try {
      await toggleBookmarkApi(id);
    } catch {
      setOpportunities((prev) => prev.map(flip));
      setBookmarkIds(flipIds);
      if (selectedOpportunity?.id === id) {
        setSelectedOpportunity((prev) => (prev ? flip(prev) : null));
      }
      toast.error(t('Failed to update bookmark on server', 'មិនអាចធ្វើបច្ចុប្បន្នភាពចំណាំនៅលើម៉ាស៊ីនមេបានទេ'));
    }
  };

  const handleUpdateStatus = (id: number, status: ApplicationStatus) => {
    setTrackers((prev) => ({ ...prev, [id]: status }));
    updateApplicationTracker(id, status);
  };

  const handleInitiateApply = (opp: Opportunity) => {
    const user = currentUser || getStoredUser();
    if (!user) {
      setTargetApplyOpportunity(opp);
      setShowAuthPrompt(true);
      return;
    }
    if (user.role === 'student' || user.role === 'public') {
      setTargetApplyOpportunity(opp);
      setShowApplyModal(true);
    } else {
      toast.info(
        t(`Signed in as ${roleLabel(user.role, 'en').toUpperCase()}`, `បានចូលជា ${roleLabel(user.role, 'km')}`),
        {
          description: t(
            'Applications are reserved for student accounts. You can create or manage cards in your Dashboard.',
            'ការដាក់ពាក្យសម្រាប់តែគណនីសិស្សប៉ុណ្ណោះ។ អ្នកអាចបង្កើត ឬគ្រប់គ្រងកាតនៅក្នុងផ្ទាំងគ្រប់គ្រងរបស់អ្នក។'
          ),
        }
      );
    }
  };

  const handleApplicationSubmitted = (opportunityId: number) => {
    setTrackers((prev) => ({ ...prev, [opportunityId]: 'applied' }));
  };

  const handleCardCreated = (newOpp: Opportunity) => {
    setOpportunities((prev) => [newOpp, ...prev]);
  };

  const isKm = language === 'km';

  return (
    <div
      lang={language}
      className={`min-h-screen bg-slate-50 flex flex-col text-slate-900 selection:bg-blue-100 selection:text-blue-900 ${
        isKm ? 'font-khmer leading-relaxed' : 'font-sans'
      }`}
    >
      <Navbar bookmarkCount={pipelineCount} />

      <main className="flex-1">
        {/* Page Hero / Header Strip */}
        <section className="bg-gradient-to-b from-emerald-50/60 via-purple-50/30 to-slate-50 border-b border-slate-200/80 py-8 sm:py-10">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-5">
            <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
              <div className="space-y-2 max-w-2xl">
                <div className="inline-flex items-center space-x-1.5 px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200/80 text-xs font-bold">
                  <GraduationCap className="w-3.5 h-3.5 text-emerald-600" />
                  <span>{isKm ? 'កម្រងឱកាសពីគ្រូ & មន្ត្រីការងារ' : 'Faculty & Career Officer Collections'}</span>
                </div>

                <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
                  {isKm
                    ? 'កម្រងអាហារូបករណ៍ កម្មសិក្សា និងកិច្ចការសាលាដែលបានជ្រើសរើស'
                    : 'Curated Bundles Shared by Professors & Career Advisors'}
                </h1>

                <p className="text-xs sm:text-sm text-slate-600 font-medium">
                  {isKm
                    ? 'ស្វែងរកបណ្តុំឱកាសដែលរៀបចំឡើងតាមមហាវិទ្យាល័យ និងជំនាញសិក្សា ព្រមទាំងតួនាទីសម្រាប់សិស្ស គ្រូ និងបុគ្គលិក។'
                    : 'Explore cohort-ready scholarship bundles, faculty recommendations, and dedicated role dashboards in one workspace.'}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <Link
                  href="/"
                  className="px-4 py-2.5 rounded-2xl bg-white hover:bg-slate-100 text-slate-800 border border-slate-200 text-xs font-bold shadow-2xs flex items-center space-x-1.5 transition-colors"
                >
                  <Compass className="w-3.5 h-3.5 text-blue-600" />
                  <span>{isKm ? 'ស្វែងរកឱកាស' : 'Explore Catalog'}</span>
                </Link>

                <Link
                  href="/teacher"
                  className="px-3.5 py-2.5 rounded-2xl bg-purple-50 hover:bg-purple-100 text-purple-800 border border-purple-200/80 text-xs font-bold flex items-center space-x-1.5 transition-colors"
                >
                  <Users className="w-3.5 h-3.5 text-purple-600" />
                  <span>{isKm ? 'ផ្ទាំងគ្រប់គ្រងគ្រូ' : 'Teacher Portal'}</span>
                </Link>

                <Link
                  href="/staff"
                  className="px-3.5 py-2.5 rounded-2xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200/80 text-xs font-bold flex items-center space-x-1.5 transition-colors"
                >
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                  <span>{isKm ? 'ផ្ទាំងគ្រប់គ្រងបុគ្គលិក' : 'Staff Portal'}</span>
                </Link>
              </div>
            </div>
          </div>
        </section>

        {/* Relocated Interactive Role Status & Action Banner */}
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-2">
          <div className="p-4 rounded-3xl bg-gradient-to-r from-blue-600/10 via-indigo-600/10 to-violet-600/10 border border-blue-200/80 flex flex-col md:flex-row items-center justify-between gap-4">
            <div className="flex items-center space-x-3 text-xs w-full md:w-auto">
              <div className="w-10 h-10 rounded-2xl bg-blue-600 text-white flex items-center justify-center font-bold shrink-0 shadow-sm">
                {currentUser ? (
                  currentUser.role === 'teacher' ? (
                    <Users className="w-5 h-5" />
                  ) : currentUser.role === 'staff' ? (
                    <ShieldCheck className="w-5 h-5" />
                  ) : (
                    <GraduationCap className="w-5 h-5" />
                  )
                ) : (
                  <GraduationCap className="w-5 h-5" />
                )}
              </div>
              <div>
                {currentUser ? (
                  <div>
                    <p className="font-extrabold text-slate-900 text-sm">
                      {currentUser.role === 'student' && (isKm ? `គណនីសិស្ស៖ ${currentUser.full_name}` : `Logged in as Student: ${currentUser.full_name}`)}
                      {currentUser.role === 'public' && (isKm ? `គណនីបេក្ខជន៖ ${currentUser.full_name}` : `Logged in as Applicant: ${currentUser.full_name}`)}
                      {currentUser.role === 'teacher' && (isKm ? `សិទ្ធិគ្រូបង្រៀន៖ ${currentUser.full_name}` : `Teacher Privileges: ${currentUser.full_name}`)}
                      {currentUser.role === 'staff' && (isKm ? `សិទ្ធិមន្ត្រីការងារ៖ ${currentUser.full_name}` : `Career Staff Privileges: ${currentUser.full_name}`)}
                      {currentUser.role === 'admin' && (isKm ? `អ្នកគ្រប់គ្រងប្រព័ន្ធ៖ ${currentUser.full_name}` : `System Administrator: ${currentUser.full_name}`)}
                    </p>
                    <p className="text-[11px] text-slate-600">
                      {(currentUser.role === 'student' || currentUser.role === 'public') &&
                        (isKm
                          ? 'ជ្រើសរើសកាតណាមួយពីកម្រងខាងក្រោមដើម្បីមើលព័ត៌មានលម្អិត និងដាក់ពាក្យស្នើសុំ។'
                          : 'Select any card inside a curated bundle below to inspect details and apply directly.')}
                      {currentUser.role === 'teacher' &&
                        (isKm
                          ? 'អ្នកមានសិទ្ធិបង្កើតកាតកិច្ចការសាលា និងគ្រប់គ្រងបណ្តុំឱកាសសម្រាប់ថ្នាក់រៀន។'
                          : 'You have access to create school work cards and manage class collections from your dashboard.')}
                      {currentUser.role === 'staff' &&
                        (isKm
                          ? 'អ្នកអាចផ្សព្វផ្សាយឱកាសផ្លូវការ និងពិនិត្យទិន្នន័យស្ថិតិនៃការចូលរួមរបស់សិស្ស។'
                          : 'You can publish verified institutional opportunities and monitor live student engagement metrics.')}
                      {currentUser.role === 'admin' &&
                        (isKm
                          ? 'ការគ្រប់គ្រងពេញលេញលើដំណើរការស្រង់ទិន្នន័យ ប្រភព និងសិទ្ធិអ្នកប្រើប្រាស់។'
                          : 'Full administrative control over scrapers, sources, and user privileges.')}
                    </p>
                  </div>
                ) : (
                  <div>
                    <p className="font-extrabold text-slate-900 text-sm">
                      {isKm ? 'សិស្សចង់ដាក់ពាក្យស្នើសុំ?' : 'Students: Looking to Apply for Curated Opportunities?'}
                    </p>
                    <p className="text-[0.75rem] text-slate-600">
                      {isKm
                        ? 'សូមបង្កើតគណនីជាសិស្ស (Student) ដើម្បីជ្រើសរើសកាតការងារ ឬកិច្ចការសាលា ហើយដាក់ពាក្យស្នើសុំភ្លាមៗ។'
                        : 'Students must register to create an account and apply directly. Teachers and staff can create collections and listings in their dashboards.'}
                    </p>
                  </div>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-center sm:justify-end gap-2 w-full md:w-auto shrink-0">
              {currentUser ? (
                currentUser.role === 'teacher' ? (
                  <>
                    <button
                      onClick={() => setShowTeacherCardModal(true)}
                      className="px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded-2xl text-xs font-bold shadow-sm flex items-center space-x-1.5 transition-all"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>{isKm ? 'បង្កើតកាតកិច្ចការសាលា' : 'Create School Work Card'}</span>
                    </button>
                    <Link
                      href="/teacher"
                      className="px-3.5 py-2 bg-white hover:bg-slate-50 text-slate-800 border border-slate-200 rounded-2xl text-xs font-bold transition-colors"
                    >
                      {isKm ? 'ផ្ទាំងគ្រប់គ្រងគ្រូ' : 'Teacher Dashboard'}
                    </Link>
                  </>
                ) : currentUser.role === 'staff' ? (
                  <>
                    <button
                      onClick={() => setShowStaffPostModal(true)}
                      className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-2xl text-xs font-bold shadow-sm flex items-center space-x-1.5 transition-all"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>{isKm ? 'ផ្សព្វផ្សាយឱកាសផ្លូវការ' : 'Post Verified Opportunity'}</span>
                    </button>
                    <Link
                      href="/staff"
                      className="px-3.5 py-2 bg-white hover:bg-slate-50 text-slate-800 border border-slate-200 rounded-2xl text-xs font-bold transition-colors"
                    >
                      {isKm ? 'ផ្ទាំងគ្រប់គ្រងបុគ្គលិក' : 'Staff Dashboard'}
                    </Link>
                  </>
                ) : (
                  <Link
                    href="/#work-catalog"
                    className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-2xl text-xs font-bold shadow-sm transition-all flex items-center space-x-1"
                  >
                    <span>{isKm ? 'ស្វែងរកឱកាសទាំងអស់' : 'Browse Full Catalog'}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                )
              ) : (
                <>
                  <Link
                    href="/login?mode=register&role=student"
                    className="px-4 py-2 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white rounded-2xl text-xs font-bold shadow-sm flex items-center space-x-1.5 transition-all"
                  >
                    <UserCheck className="w-3.5 h-3.5" />
                    <span>{isKm ? 'ចុះឈ្មោះជាសិស្ស' : 'Register as Student'}</span>
                  </Link>
                  <Link
                    href="/login?mode=signin"
                    className="px-3.5 py-2 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 rounded-2xl text-xs font-bold transition-colors"
                  >
                    {isKm ? 'ចូលគណនី' : 'Sign In'}
                  </Link>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Curated Collections Board */}
        <TeacherCurationView
          opportunities={opportunities}
          onSelect={setSelectedOpportunity}
        />

        {/* Relocated Role Pathways Ecosystem */}
        <RolePathwaysSection
          currentUser={currentUser}
          language={language}
          onOpenTeacherPostModal={() => setShowTeacherCardModal(true)}
          onOpenStaffPostModal={() => setShowStaffPostModal(true)}
          onScrollToCatalog={() => router.push('/#work-catalog')}
        />
      </main>

      <OpportunityModal
        opportunity={selectedOpportunity}
        onClose={() => setSelectedOpportunity(null)}
        onToggleBookmark={handleToggleBookmark}
        onUpdateStatus={handleUpdateStatus}
        currentStatus={selectedOpportunity ? trackers[selectedOpportunity.id] : 'saved'}
        onApply={handleInitiateApply}
        isApplied={selectedOpportunity ? trackers[selectedOpportunity.id] === 'applied' : false}
        language={language}
      />

      <AuthPromptModal
        isOpen={showAuthPrompt}
        onClose={() => setShowAuthPrompt(false)}
        opportunity={targetApplyOpportunity}
      />

      <StudentApplyModal
        isOpen={showApplyModal}
        onClose={() => setShowApplyModal(false)}
        opportunity={targetApplyOpportunity}
        currentUser={currentUser}
        onApplicationSubmitted={handleApplicationSubmitted}
      />

      <TeacherPostCardModal
        isOpen={showTeacherCardModal}
        onClose={() => setShowTeacherCardModal(false)}
        onCardCreated={handleCardCreated}
      />

      <StaffPostModal
        isOpen={showStaffPostModal}
        onClose={() => setShowStaffPostModal(false)}
        onAddOpportunity={handleCardCreated}
      />

      <Footer language={language} onLanguageToggle={toggleLanguage} />
    </div>
  );
}
