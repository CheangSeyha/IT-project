'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Opportunity, ApplicationStatus, User } from '@/types';
import { useLanguage, roleLabel, dateLocale } from '@/lib/i18n';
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
import { ApplicationTrackerView } from '@/components/ApplicationTrackerView';
import { HowItWorksSection } from '@/components/HowItWorksSection';
import { OpportunityModal } from '@/components/OpportunityModal';
import { AuthPromptModal } from '@/components/AuthPromptModal';
import { StudentApplyModal } from '@/components/StudentApplyModal';
import { Footer } from '@/components/Footer';
import {
  LayoutDashboard,
  Compass,
  UserCheck,
  Calendar,
  CheckCircle2,
  ArrowRight,
  Briefcase,
  Award,
  GraduationCap,
  Sparkles,
  LogIn,
} from 'lucide-react';

export default function ApplicationsPage() {
  const router = useRouter();
  const { language, setLanguage, toggleLanguage, t } = useLanguage();
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [opportunities, setOpportunities] = useState<Opportunity[]>([]);
  const [trackedOpportunities, setTrackedOpportunities] = useState<Opportunity[]>([]);
  const [bookmarkedOpportunities, setBookmarkedOpportunities] = useState<Opportunity[]>([]);
  const [bookmarkIds, setBookmarkIds] = useState<Set<number>>(new Set());
  const [trackers, setTrackers] = useState<Record<number, ApplicationStatus>>({});

  const [selectedOpportunity, setSelectedOpportunity] = useState<Opportunity | null>(null);
  const [targetApplyOpportunity, setTargetApplyOpportunity] = useState<Opportunity | null>(null);
  const [showAuthPrompt, setShowAuthPrompt] = useState(false);
  const [showApplyModal, setShowApplyModal] = useState(false);

  useEffect(() => {
    const user = getStoredUser();
    setCurrentUser(user);
    const savedLang = getStoredLanguage();
    setLanguage(savedLang);
    if (typeof document !== 'undefined') {
      document.documentElement.lang = savedLang;
    }

    fetchOpportunities(undefined, { page: 1, pageSize: 24 })
      .then((data) => {
        if (data?.items) setOpportunities(data.items);
      })
      .catch(() => {});

    if (!user) return;

    fetchTrackedApplications()
      .then(({ statuses, opportunities: tracked }) => {
        setTrackers(statuses);
        setTrackedOpportunities(tracked);
      })
      .catch((err: Error) => toast.error(err.message));

    fetchBookmarks()
      .then((list) => {
        setBookmarkedOpportunities(list);
        setBookmarkIds(new Set(list.map((o) => o.id)));
      })
      .catch(() => {});
  }, [setLanguage]);

  const pipelineStatuses = useMemo(() => {
    const statuses: Record<number, ApplicationStatus> = { ...trackers };
    bookmarkIds.forEach((id) => {
      if (!(id in statuses)) statuses[id] = 'saved';
    });
    return statuses;
  }, [trackers, bookmarkIds]);

  const pipelineCount = Object.keys(pipelineStatuses).length;

  const trackerOpportunities = useMemo(() => {
    const seen = new Set(opportunities.map((o) => o.id));
    const extra = [...trackedOpportunities, ...bookmarkedOpportunities].filter((o) => {
      if (seen.has(o.id)) return false;
      seen.add(o.id);
      return true;
    });
    return [...opportunities, ...extra];
  }, [opportunities, trackedOpportunities, bookmarkedOpportunities]);

  const upcomingDeadlines = useMemo(() => {
    const now = Date.now();
    const trackedIds = new Set(Object.keys(pipelineStatuses).map(Number));
    const pool = trackerOpportunities.filter((o) => trackedIds.has(o.id) && o.deadline);
    return pool
      .filter((o) => new Date(o.deadline as string).getTime() >= now - 86400000)
      .sort((a, b) => new Date(a.deadline as string).getTime() - new Date(b.deadline as string).getTime())
      .slice(0, 3);
  }, [trackerOpportunities, pipelineStatuses]);

  const handleUpdateStatus = (id: number, status: ApplicationStatus) => {
    setTrackers((prev) => ({ ...prev, [id]: status }));
    updateApplicationTracker(id, status);
  };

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
    const flipList = (list: Opportunity[]) => {
      if (list.some((o) => o.id === id)) return list.filter((o) => o.id !== id);
      const opp =
        trackerOpportunities.find((o) => o.id === id) ??
        (selectedOpportunity?.id === id ? selectedOpportunity : null);
      return opp ? [...list, { ...opp, is_bookmarked: true }] : list;
    };

    setOpportunities((prev) => prev.map(flip));
    setBookmarkIds(flipIds);
    setBookmarkedOpportunities(flipList);
    if (selectedOpportunity?.id === id) {
      setSelectedOpportunity((prev) => (prev ? flip(prev) : null));
    }

    try {
      await toggleBookmarkApi(id);
    } catch {
      setOpportunities((prev) => prev.map(flip));
      setBookmarkIds(flipIds);
      setBookmarkedOpportunities(flipList);
      if (selectedOpportunity?.id === id) {
        setSelectedOpportunity((prev) => (prev ? flip(prev) : null));
      }
      toast.error(t('Failed to update bookmark on server', 'មិនអាចធ្វើបច្ចុប្បន្នភាពចំណាំនៅលើម៉ាស៊ីនមេបានទេ'));
    }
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
            'Applications are reserved for student accounts.',
            'ការដាក់ពាក្យសម្រាប់តែគណនីសិស្សប៉ុណ្ណោះ។'
          ),
        }
      );
    }
  };

  const handleApplicationSubmitted = (opportunityId: number) => {
    setTrackers((prev) => ({ ...prev, [opportunityId]: 'applied' }));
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
        <section className="bg-gradient-to-b from-purple-50/70 via-blue-50/30 to-slate-50 border-b border-slate-200/80 py-8 sm:py-10">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-5">
            <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
              <div className="space-y-2 max-w-2xl">
                <div className="inline-flex items-center space-x-1.5 px-3 py-1 rounded-full bg-purple-50 text-purple-700 border border-purple-200/80 text-xs font-bold">
                  <LayoutDashboard className="w-3.5 h-3.5 text-purple-600" />
                  <span>{isKm ? 'កម្មវិធីតាមដានការដាក់ពាក្យ' : 'Application Tracker Workspace'}</span>
                </div>

                <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
                  {isKm
                    ? 'គ្រប់គ្រង និងតាមដានរាល់ដំណាក់កាលនៃការដាក់ពាក្យរបស់អ្នក'
                    : 'Manage Every Job, Internship & Scholarship Milestone'}
                </h1>

                <p className="text-xs sm:text-sm text-slate-600 font-medium">
                  {isKm
                    ? 'រៀបចំឱកាសដែលបានរក្សាទុក តាមដានថ្ងៃផុតកំណត់ និងផ្លាស់ប្តូរស្ថានភាពពីការរៀបចំឯកសារ រហូតដល់ទទួលបានការផ្តល់ជូន។'
                    : 'Organize bookmarked listings, stay ahead of upcoming deadlines, and move applications from Saved to Offered.'}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <Link
                  href="/"
                  className="px-4 py-2.5 rounded-2xl bg-white hover:bg-slate-100 text-slate-800 border border-slate-200 text-xs font-bold shadow-2xs flex items-center space-x-1.5 transition-colors"
                >
                  <Compass className="w-3.5 h-3.5 text-blue-600" />
                  <span>{isKm ? 'ស្វែងរកឱកាសបន្ថែម' : 'Explore Catalog'}</span>
                </Link>

                <Link
                  href="/profile"
                  className="px-4 py-2.5 rounded-2xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white text-xs font-bold shadow-sm flex items-center space-x-1.5 transition-all"
                >
                  <UserCheck className="w-3.5 h-3.5" />
                  <span>{isKm ? 'ប្រវត្តិរូបជំនាញ & ការជូនដំណឹង' : 'Skill Profile & Alerts'}</span>
                </Link>
              </div>
            </div>

            {!currentUser && (
              <div className="p-4 rounded-2xl bg-white border border-blue-200/80 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="text-xs space-y-0.5">
                  <p className="font-extrabold text-slate-900">
                    {isKm
                      ? 'ចូលគណនីដើម្បីរក្សាទុក និងធ្វើសមកាលកម្មកម្មវិធីតាមដានរបស់អ្នក'
                      : 'Sign in to sync your application pipeline across devices'}
                  </p>
                  <p className="text-slate-500">
                    {isKm
                      ? 'រាល់ចំណាំ និងស្ថានភាពការដាក់ពាក្យរបស់អ្នកនឹងត្រូវបានរក្សាទុកដោយស្វ័យប្រវត្តិក្នុងគណនីសិស្ស។'
                      : 'Bookmarks and application stages are persisted automatically to your student account.'}
                  </p>
                </div>
                <Link
                  href="/login?redirect=/applications"
                  className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold inline-flex items-center justify-center space-x-1.5 shrink-0"
                >
                  <LogIn className="w-3.5 h-3.5" />
                  <span>{isKm ? 'ចូលគណនីឥឡូវនេះ' : 'Sign In'}</span>
                </Link>
              </div>
            )}
          </div>
        </section>

        {/* Interactive Kanban Pipeline */}
        <ApplicationTrackerView
          opportunities={trackerOpportunities}
          trackers={pipelineStatuses}
          onUpdateStatus={handleUpdateStatus}
          onSelect={setSelectedOpportunity}
          language={language}
        />

        {/* Application Readiness & Upcoming Deadlines */}
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-12">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {/* Card 1: Upcoming Deadlines */}
            <div className="bg-white rounded-3xl border border-slate-200/90 p-5 shadow-2xs space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div className="flex items-center space-x-2">
                  <Calendar className="w-4 h-4 text-amber-600" />
                  <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-900">
                    {isKm ? 'ថ្ងៃផុតកំណត់ជិតមកដល់' : 'Upcoming Deadlines'}
                  </h3>
                </div>
                <span className="text-[0.7rem] font-bold px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200/70">
                  {upcomingDeadlines.length}
                </span>
              </div>

              {upcomingDeadlines.length > 0 ? (
                <div className="space-y-2.5">
                  {upcomingDeadlines.map((opp) => (
                    <button
                      key={opp.id}
                      type="button"
                      onClick={() => setSelectedOpportunity(opp)}
                      className="w-full text-left p-3 rounded-2xl bg-slate-50 hover:bg-amber-50/50 border border-slate-200/80 transition-colors space-y-1"
                    >
                      <p className="text-xs font-bold text-slate-900 line-clamp-1">{opp.title}</p>
                      <div className="flex items-center justify-between text-[0.7rem] text-slate-500">
                        <span className="truncate">{opp.organization}</span>
                        <span className="font-bold text-amber-700 shrink-0">
                          {new Date(opp.deadline as string).toLocaleDateString(dateLocale(language))}
                        </span>
                      </div>
                    </button>
                  ))}
                </div>
              ) : (
                <div className="p-4 rounded-2xl bg-slate-50 border border-dashed border-slate-200 text-center space-y-2">
                  <p className="text-xs text-slate-500 font-medium">
                    {isKm
                      ? 'មិនទាន់មានឱកាសដែលមានថ្ងៃផុតកំណត់ក្នុងបញ្ជីតាមដានទេ។'
                      : 'No tracked listings with upcoming deadlines yet.'}
                  </p>
                  <Link
                    href="/"
                    className="inline-flex items-center space-x-1 text-xs font-bold text-blue-600 hover:text-blue-800"
                  >
                    <span>{isKm ? 'ស្វែងរកឱកាស' : 'Browse catalog'}</span>
                    <ArrowRight className="w-3 h-3" />
                  </Link>
                </div>
              )}
            </div>

            {/* Card 2: Application Readiness Checklist */}
            <div className="bg-white rounded-3xl border border-slate-200/90 p-5 shadow-2xs space-y-4">
              <div className="flex items-center space-x-2 border-b border-slate-100 pb-3">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-900">
                  {isKm ? 'បញ្ជីត្រៀមឯកសារដាក់ពាក្យ' : 'Application Readiness Checklist'}
                </h3>
              </div>

              <ul className="space-y-3 text-xs text-slate-600">
                <li className="flex items-start space-x-2.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-bold text-slate-900">
                      {isKm ? 'CV ត្រូវនឹងជំនាញគោលដៅ' : 'Tailored CV & Skill Keywords'}
                    </p>
                    <p className="text-[0.7rem] text-slate-500">
                      {isKm
                        ? 'បន្ថែមជំនាញរបស់អ្នកក្នុងប្រវត្តិរូប ដើម្បីទទួលបានពិន្ទុផ្គូផ្គងខ្ពស់។'
                        : 'Keep your Profile skills updated to surface 60%+ matched roles.'}
                    </p>
                  </div>
                </li>
                <li className="flex items-start space-x-2.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-bold text-slate-900">
                      {isKm ? 'លិខិតលើកទឹកចិត្ត (SOP / Cover Letter)' : 'Motivation Letter / Statement of Purpose'}
                    </p>
                    <p className="text-[0.7rem] text-slate-500">
                      {isKm
                        ? 'រៀបចំលិខិតសម្រាប់អាហារូបករណ៍ Chevening, MEXT និងកម្មសិក្សា។'
                        : 'Prepare tailored essays for scholarships and competitive internships.'}
                    </p>
                  </div>
                </li>
                <li className="flex items-start space-x-2.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-bold text-slate-900">
                      {isKm ? 'ប្រតិចារិកពិន្ទុ និងពិន្ទុភាសា (IELTS/TOEFL)' : 'Transcripts & Language Certificates'}
                    </p>
                    <p className="text-[0.7rem] text-slate-500">
                      {isKm
                        ? 'ត្រៀមឯកសារ PDF ច្បាស់លាស់មុនពេលថ្ងៃផុតកំណត់។'
                        : 'Keep certified transcripts and test scores ready before deadlines.'}
                    </p>
                  </div>
                </li>
              </ul>
            </div>

            {/* Card 3: Quick Explore by Opportunity Type */}
            <div className="bg-white rounded-3xl border border-slate-200/90 p-5 shadow-2xs space-y-4">
              <div className="flex items-center space-x-2 border-b border-slate-100 pb-3">
                <Sparkles className="w-4 h-4 text-blue-600" />
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-900">
                  {isKm ? 'បន្ថែមឱកាសថ្មីចូលក្នុងបញ្ជី' : 'Find More to Track'}
                </h3>
              </div>

              <div className="grid grid-cols-1 gap-2 text-xs font-bold">
                <Link
                  href="/?category=job"
                  className="p-3 rounded-2xl bg-slate-50 hover:bg-blue-50 border border-slate-200/80 hover:border-blue-200 flex items-center justify-between transition-colors"
                >
                  <span className="flex items-center space-x-2 text-slate-800">
                    <Briefcase className="w-4 h-4 text-blue-600" />
                    <span>{isKm ? 'ការងារ និងអាជីព' : 'Browse Jobs'}</span>
                  </span>
                  <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
                </Link>
                <Link
                  href="/?category=scholarship"
                  className="p-3 rounded-2xl bg-slate-50 hover:bg-amber-50 border border-slate-200/80 hover:border-amber-200 flex items-center justify-between transition-colors"
                >
                  <span className="flex items-center space-x-2 text-slate-800">
                    <Award className="w-4 h-4 text-amber-600" />
                    <span>{isKm ? 'អាហារូបករណ៍អន្តរជាតិ' : 'Browse Scholarships'}</span>
                  </span>
                  <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
                </Link>
                <Link
                  href="/?category=internship"
                  className="p-3 rounded-2xl bg-slate-50 hover:bg-purple-50 border border-slate-200/80 hover:border-purple-200 flex items-center justify-between transition-colors"
                >
                  <span className="flex items-center space-x-2 text-slate-800">
                    <GraduationCap className="w-4 h-4 text-purple-600" />
                    <span>{isKm ? 'កម្មសិក្សានិស្សិត' : 'Browse Internships'}</span>
                  </span>
                  <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
                </Link>
                <Link
                  href="/?category=upskilling"
                  className="p-3 rounded-2xl bg-slate-50 hover:bg-emerald-50 border border-slate-200/80 hover:border-emerald-200 flex items-center justify-between transition-colors"
                >
                  <span className="flex items-center space-x-2 text-slate-800">
                    <Sparkles className="w-4 h-4 text-emerald-600" />
                    <span>{isKm ? 'វគ្គបណ្តុះបណ្តាល & Bootcamp' : 'Browse Upskilling'}</span>
                  </span>
                  <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
                </Link>
              </div>
            </div>
          </div>
        </section>

        {/* Relocated 3-Step Student Roadmap */}
        <HowItWorksSection
          language={language}
          onExploreClick={() => router.push('/#work-catalog')}
        />
      </main>

      <OpportunityModal
        opportunity={selectedOpportunity}
        onClose={() => setSelectedOpportunity(null)}
        onToggleBookmark={handleToggleBookmark}
        onUpdateStatus={handleUpdateStatus}
        currentStatus={selectedOpportunity ? pipelineStatuses[selectedOpportunity.id] : 'saved'}
        onApply={handleInitiateApply}
        isApplied={selectedOpportunity ? pipelineStatuses[selectedOpportunity.id] === 'applied' : false}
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

      <Footer language={language} onLanguageToggle={toggleLanguage} />
    </div>
  );
}
