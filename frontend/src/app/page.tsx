'use client';

import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import Link from 'next/link';
import { motion, AnimatePresence } from 'framer-motion';
import { toast } from 'sonner';
import { Opportunity, ApplicationStatus, UserRole, FilterState, User } from '@/types';
import { useLanguage, roleLabel, categoryLabel } from '@/lib/i18n';
import {
  fetchOpportunities,
  fetchCategoryCounts,
  getStoredUser,
  getStoredLanguage,
  fetchTrackedApplications,
  fetchBookmarks,
  updateApplicationTracker,
  toggleBookmarkApi,
  canGetMatchScores,
  HIGH_MATCH_THRESHOLD,
  CATALOGUE_PAGE_SIZE,
} from '@/services/api';
import { Navbar } from '@/components/Navbar';
import { HeroSection } from '@/components/HeroSection';
import { RolePathwaysSection } from '@/components/RolePathwaysSection';
import { FilterSidebar } from '@/components/FilterSidebar';
import { OpportunityCard } from '@/components/OpportunityCard';
import { OpportunityModal } from '@/components/OpportunityModal';
import { AuthPromptModal } from '@/components/AuthPromptModal';
import { StudentApplyModal } from '@/components/StudentApplyModal';
import { TeacherPostCardModal } from '@/components/TeacherPostCardModal';
import { StaffPostModal } from '@/components/StaffPostModal';
import { ApplicationTrackerView } from '@/components/ApplicationTrackerView';
import { TeacherCurationView } from '@/components/TeacherCurationView';
import { PartnerEcosystemSection } from '@/components/PartnerEcosystemSection';
import { PlatformFeaturesSection } from '@/components/PlatformFeaturesSection';
import { HowItWorksSection } from '@/components/HowItWorksSection';
import { FaqSection } from '@/components/FaqSection';
import { CtaSection } from '@/components/CtaSection';
import { Footer } from '@/components/Footer';
import {
  Compass,
  RefreshCw,
  X,
  GraduationCap,
  Users,
  ShieldCheck,
  Plus,
  ArrowRight,
  UserCheck,
} from 'lucide-react';

const SEARCH_DEBOUNCE_MS = 400;

export default function HomePage() {
  const [currentView, setCurrentView] = useState<'opportunities' | 'tracker' | 'curation'>('opportunities');
  const [activeRole, setActiveRole] = useState<UserRole>('student');
  const { language, setLanguage, toggleLanguage, t } = useLanguage();
  // Read inside loadOpportunities so its toasts follow the language without refetching on a toggle.
  const tRef = useRef(t);
  tRef.current = t;
  const [categoryCounts, setCategoryCounts] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [currentUser, setCurrentUser] = useState<User | null>(null);

  // Modals state
  const [selectedOpportunity, setSelectedOpportunity] = useState<Opportunity | null>(null);
  const [targetApplyOpportunity, setTargetApplyOpportunity] = useState<Opportunity | null>(null);
  const [showAuthPrompt, setShowAuthPrompt] = useState(false);
  const [showApplyModal, setShowApplyModal] = useState(false);
  const [showTeacherCardModal, setShowTeacherCardModal] = useState(false);
  const [showStaffPostModal, setShowStaffPostModal] = useState(false);

  // Filters state
  const [filters, setFilters] = useState<FilterState>({
    searchQuery: '',
    category: 'all',
    locationType: 'all',
    provinceCity: '',
    country: '',
    fieldOfStudy: '',
    educationLevel: '',
    workFormat: 'all',
    visaSponsorshipOnly: false,
    closingSoonOnly: false,
    verifiedOnly: false,
    highMatchOnly: false,
  });

  // What's typed in the search box; it becomes filters.searchQuery after a short pause (or on Enter).
  const [searchText, setSearchText] = useState('');
  useEffect(() => {
    const t = setTimeout(() => {
      setFilters(prev => (prev.searchQuery === searchText ? prev : { ...prev, searchQuery: searchText }));
    }, SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [searchText]);

  // Opportunities state: the pages loaded so far, and how many match in total.
  const [opportunities, setOpportunities] = useState<Opportunity[]>([]);
  const [totalMatching, setTotalMatching] = useState(0);
  const [page, setPage] = useState(1);
  const latestRequest = useRef(0); // ignore responses from filters that are no longer current

  // Kept separately so neither depends on which page of listings is loaded.
  const [bookmarkIds, setBookmarkIds] = useState<Set<number>>(new Set());
  const [bookmarkedOpportunities, setBookmarkedOpportunities] = useState<Opportunity[]>([]);
  const [trackedOpportunities, setTrackedOpportunities] = useState<Opportunity[]>([]);
  const canMatch = canGetMatchScores(currentUser);

  // The match filter means nothing without a score (e.g. after signing out).
  useEffect(() => {
    if (!canMatch) setFilters(prev => (prev.highMatchOnly ? { ...prev, highMatchOnly: false } : prev));
  }, [canMatch]);

  // Application tracker map (opportunityId -> ApplicationStatus)
  const [trackers, setTrackers] = useState<Record<number, ApplicationStatus>>({});

  // Check current session
  useEffect(() => {
    const user = getStoredUser();
    setCurrentUser(user);
    if (user) {
      setActiveRole(user.role);
    }
    const savedLang = getStoredLanguage();
    setLanguage(savedLang);
    if (typeof document !== 'undefined') {
      document.documentElement.lang = savedLang;
      const params = new URLSearchParams(window.location.search);
      const view = params.get('view');
      if (view === 'tracker' || view === 'curation') {
        setCurrentView(view);
      }
    }

    fetchCategoryCounts().then(counts => {
      if (counts) setCategoryCounts(counts);
    });
  }, [setLanguage]);

  // Fetch the signed-in user's applications and bookmarks (all of them, not just this page's)
  useEffect(() => {
    if (!currentUser) {
      setTrackers({});
      setTrackedOpportunities([]);
      setBookmarkIds(new Set());
      setBookmarkedOpportunities([]);
      return;
    }
    fetchTrackedApplications()
      .then(({ statuses, opportunities: tracked }) => {
        setTrackers(statuses);
        setTrackedOpportunities(tracked);
      })
      .catch((err: Error) => toast.error(err.message));
    fetchBookmarks()
      .then(list => {
        setBookmarkedOpportunities(list);
        setBookmarkIds(new Set(list.map(o => o.id)));
      })
      .catch(() => {});
  }, [currentUser]);

  // Load the first page whenever the filters change (and record the search for staff analytics)
  const loadOpportunities = useCallback(async (showToast = false) => {
    const request = ++latestRequest.current;
    setLoading(true);
    try {
      const [data, counts] = await Promise.all([
        fetchOpportunities(filters, { page: 1, pageSize: CATALOGUE_PAGE_SIZE, logSearch: true }),
        fetchCategoryCounts(filters),
      ]);
      if (request !== latestRequest.current) return;
      setOpportunities(data.items);
      setTotalMatching(data.total);
      setPage(1);
      setCategoryCounts(counts);
      if (showToast) {
        toast.success(tRef.current('Opportunity listings updated', 'បានធ្វើបច្ចុប្បន្នភាពបញ្ជីឱកាស'), {
          description: tRef.current(
            `${data.total} matching ${data.total === 1 ? 'opportunity' : 'opportunities'}.`,
            `មានឱកាសត្រូវគ្នាចំនួន ${data.total}។`
          ),
        });
      }
    } catch (err) {
      console.error(err);
      if (showToast && request === latestRequest.current) {
        toast.error(tRef.current('Failed to sync listings from server', 'មិនអាចធ្វើសមកាលកម្មបញ្ជីពីម៉ាស៊ីនមេបានទេ'));
      }
    } finally {
      if (request === latestRequest.current) setLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    loadOpportunities(false);
  }, [loadOpportunities]);

  const hasMore = opportunities.length < totalMatching;

  const loadMore = async () => {
    const request = latestRequest.current;
    setLoadingMore(true);
    try {
      const next = await fetchOpportunities(filters, { page: page + 1, pageSize: CATALOGUE_PAGE_SIZE });
      if (request !== latestRequest.current) return; // filters changed meanwhile
      setOpportunities(prev => {
        const seen = new Set(prev.map(o => o.id));
        return [...prev, ...next.items.filter(o => !seen.has(o.id))];
      });
      setTotalMatching(next.total);
      setPage(page + 1);
    } catch {
      toast.error(t("Couldn't load more listings", 'មិនអាចផ្ទុកបញ្ជីបន្ថែមបានទេ'), {
        description: t('Check your connection and try again.', 'សូមពិនិត្យការតភ្ជាប់ ហើយព្យាយាមម្តងទៀត។'),
      });
    } finally {
      setLoadingMore(false);
    }
  };

  // Enter / Search button: apply what's typed right away instead of waiting for the pause.
  const submitSearch = () => {
    if (filters.searchQuery !== searchText) {
      setFilters(prev => ({ ...prev, searchQuery: searchText }));
    } else {
      loadOpportunities(true);
    }
  };

  const clearSearch = () => {
    setSearchText('');
    setFilters(prev => ({ ...prev, searchQuery: '' }));
  };

  // Bookmarking handler
  const handleToggleBookmark = async (id: number) => {
    const user = currentUser || getStoredUser();
    if (!user) {
      setShowAuthPrompt(true);
      return;
    }
    const flip = (item: Opportunity) => (item.id === id ? { ...item, is_bookmarked: !item.is_bookmarked } : item);
    const flipIds = (ids: Set<number>) => {
      const next = new Set(ids);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    };
    // Keep the listing itself too, so it shows under "Saved for Later" even if it isn't on a loaded page.
    const flipList = (list: Opportunity[]) => {
      if (list.some(o => o.id === id)) return list.filter(o => o.id !== id);
      const opp = opportunities.find(o => o.id === id) ?? (selectedOpportunity?.id === id ? selectedOpportunity : null);
      return opp ? [...list, { ...opp, is_bookmarked: true }] : list;
    };
    setOpportunities(prev => prev.map(flip));
    setBookmarkIds(flipIds);
    setBookmarkedOpportunities(flipList);
    if (selectedOpportunity && selectedOpportunity.id === id) {
      setSelectedOpportunity(prev => prev ? flip(prev) : null);
    }
    try {
      await toggleBookmarkApi(id);
    } catch {
      // Put it back the way it was, so the screen matches the server.
      setOpportunities(prev => prev.map(flip));
      setBookmarkIds(flipIds);
      setBookmarkedOpportunities(flipList);
      if (selectedOpportunity && selectedOpportunity.id === id) {
        setSelectedOpportunity(prev => prev ? flip(prev) : null);
      }
      toast.error(t('Failed to update bookmark on server', 'មិនអាចធ្វើបច្ចុប្បន្នភាពចំណាំនៅលើម៉ាស៊ីនមេបានទេ'));
    }
  };

  // Application status update handler
  const handleUpdateStatus = (id: number, status: ApplicationStatus) => {
    setTrackers(prev => ({
      ...prev,
      [id]: status,
    }));
    updateApplicationTracker(id, status);
  };

  // Initiate Student Apply Flow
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
      toast.info(t(`Signed in as ${roleLabel(user.role, 'en').toUpperCase()}`, `បានចូលជា ${roleLabel(user.role, 'km')}`), {
        description: t(
          'Applications are reserved for student accounts. You can create or manage cards in your Dashboard.',
          'ការដាក់ពាក្យសម្រាប់តែគណនីសិស្សប៉ុណ្ណោះ។ អ្នកអាចបង្កើត ឬគ្រប់គ្រងកាតនៅក្នុងផ្ទាំងគ្រប់គ្រងរបស់អ្នក។'
        ),
      });
    }
  };

  // Handle successful application submit
  const handleApplicationSubmitted = (opportunityId: number) => {
    setTrackers(prev => ({
      ...prev,
      [opportunityId]: 'applied',
    }));
  };

  // Handle card created by teacher or staff
  const handleCardCreated = (newOpp: Opportunity) => {
    setOpportunities(prev => [newOpp, ...prev]);
    setTotalMatching(n => n + 1);
  };

  const handleResetFilters = () => {
    setSearchText('');
    setFilters({
      searchQuery: '',
      category: 'all',
      locationType: 'all',
      provinceCity: '',
      country: '',
      fieldOfStudy: '',
      educationLevel: '',
      workFormat: 'all',
      visaSponsorshipOnly: false,
      closingSoonOnly: false,
      verifiedOnly: false,
      highMatchOnly: false,
    });
    toast.info(t('All search filters reset', 'តម្រងស្វែងរកទាំងអស់ត្រូវបានកំណត់ឡើងវិញ'));
  };

  // The board shows tracked applications plus bookmarks; a bookmark not yet tracked sits in "Saved for Later".
  const pipelineStatuses = useMemo(() => {
    const statuses: Record<number, ApplicationStatus> = { ...trackers };
    bookmarkIds.forEach(id => {
      if (!(id in statuses)) statuses[id] = 'saved';
    });
    return statuses;
  }, [trackers, bookmarkIds]);
  const pipelineCount = Object.keys(pipelineStatuses).length;

  // The tracker board needs every tracked listing, including ones not on the loaded pages.
  const trackerOpportunities = useMemo(() => {
    const seen = new Set(opportunities.map(o => o.id));
    const extra = [...trackedOpportunities, ...bookmarkedOpportunities].filter(o => {
      if (seen.has(o.id)) return false;
      seen.add(o.id);
      return true;
    });
    return [...opportunities, ...extra];
  }, [opportunities, trackedOpportunities, bookmarkedOpportunities]);

  // A new view starts at the top, not wherever the catalogue was scrolled to.
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [currentView]);

  const scrollToCatalog = () => {
    const el = document.getElementById('work-catalog');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth' });
    }
  };

  return (
    <div
      lang={language}
      className={`min-h-screen bg-slate-50 flex flex-col text-slate-900 selection:bg-blue-100 selection:text-blue-900 ${
        language === 'km' ? 'font-khmer leading-relaxed' : 'font-sans'
      }`}
    >
      {/* Top Navbar */}
      <Navbar
        currentView={currentView}
        setCurrentView={setCurrentView}
        activeRole={activeRole}
        setActiveRole={setActiveRole}
        bookmarkCount={pipelineCount}
        locationScope={filters.locationType}
        setLocationScope={(scope) => setFilters(prev => ({ ...prev, locationType: scope }))}
        language={language}
        setLanguage={setLanguage}
      />

      {/* Main View Switcher with Animated Transitions */}
      <AnimatePresence mode="wait">
        {currentView === 'tracker' ? (
          <motion.div
            key="tracker"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.2 }}
            className="flex-1"
          >
            <ApplicationTrackerView
              opportunities={trackerOpportunities}
              trackers={pipelineStatuses}
              onUpdateStatus={handleUpdateStatus}
              onSelect={setSelectedOpportunity}
              language={language}
            />
          </motion.div>
        ) : currentView === 'curation' ? (
          <motion.div
            key="curation"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.2 }}
            className="flex-1"
          >
            <TeacherCurationView
              opportunities={opportunities}
              onSelect={setSelectedOpportunity}
            />
          </motion.div>
        ) : (
          /* Default Client Catalog View */
          <main key="opportunities" className="flex-1">
            {/* 1. Hero Section */}
            <HeroSection
              searchQuery={searchText}
              setSearchQuery={setSearchText}
              selectedCategory={filters.category}
              setSelectedCategory={(cat) => {
                setFilters(prev => ({ ...prev, category: cat }));
                scrollToCatalog();
              }}
              locationScope={filters.locationType}
              setLocationScope={(scope) => setFilters(prev => ({ ...prev, locationType: scope }))}
              totalCount={totalMatching}
              categoryCounts={categoryCounts}
              language={language}
              onSearchSubmit={() => {
                submitSearch();
                scrollToCatalog();
              }}
            />

            {/* Institutional Partner Network & Official Sponsors */}
            <PartnerEcosystemSection language={language} />

            {/* 2. Customized Role Ecosystem Section (Requested by User) */}
            <RolePathwaysSection
              currentUser={currentUser}
              language={language}
              onOpenTeacherPostModal={() => setShowTeacherCardModal(true)}
              onOpenStaffPostModal={() => setShowStaffPostModal(true)}
              onScrollToCatalog={scrollToCatalog}
            />

            {/* 3. Interactive Role Status & Action Banner */}
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-2 pb-4">
              <div className="p-4 rounded-3xl bg-gradient-to-r from-blue-600/10 via-indigo-600/10 to-violet-600/10 border border-blue-200/80 flex flex-col md:flex-row items-center justify-between gap-4">
                <div className="flex items-center space-x-3 text-xs">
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
                          {currentUser.role === 'student' && (language === 'km' ? `គណនីសិស្ស៖ ${currentUser.full_name}` : `Logged in as Student: ${currentUser.full_name}`)}
                          {currentUser.role === 'public' && (language === 'km' ? `គណនីបេក្ខជន៖ ${currentUser.full_name}` : `Logged in as Applicant: ${currentUser.full_name}`)}
                          {currentUser.role === 'teacher' && (language === 'km' ? `សិទ្ធិគ្រូបង្រៀន៖ ${currentUser.full_name}` : `Teacher Privileges: ${currentUser.full_name}`)}
                          {currentUser.role === 'staff' && (language === 'km' ? `សិទ្ធិមន្ត្រីការងារ៖ ${currentUser.full_name}` : `Career Staff Privileges: ${currentUser.full_name}`)}
                          {currentUser.role === 'admin' && (language === 'km' ? `អ្នកគ្រប់គ្រងប្រព័ន្ធ៖ ${currentUser.full_name}` : `System Administrator: ${currentUser.full_name}`)}
                        </p>
                        <p className="text-[11px] text-slate-600">
                          {(currentUser.role === 'student' || currentUser.role === 'public') &&
                            (language === 'km'
                              ? 'ស្វែងរកឱកាសខាងក្រោម ជ្រើសរើសកាតដើម្បីដាក់ពាក្យស្នើសុំ និងតាមដានដំណាក់កាលនៅក្នុងទំព័រពាក្យស្នើសុំ។'
                              : 'Browse below, select any card to apply directly, and monitor your milestones in My Applications.')}
                          {currentUser.role === 'teacher' &&
                            (language === 'km'
                              ? 'អ្នកមានសិទ្ធិបង្កើតកាតកិច្ចការសាលា និងគ្រប់គ្រងបណ្តុំឱកាសសម្រាប់ថ្នាក់រៀន។'
                              : 'You have access to create school work cards and manage class collections from your dashboard.')}
                          {currentUser.role === 'staff' &&
                            (language === 'km'
                              ? 'អ្នកអាចផ្សព្វផ្សាយឱកាសផ្លូវការ និងពិនិត្យទិន្នន័យស្ថិតិនៃការចូលរួមរបស់សិស្ស។'
                              : 'You can publish verified institutional opportunities and monitor live student engagement metrics.')}
                          {currentUser.role === 'admin' &&
                            (language === 'km'
                              ? 'ការគ្រប់គ្រងពេញលេញលើដំណើរការស្រង់ទិន្នន័យ ប្រភព និងសិទ្ធិអ្នកប្រើប្រាស់។'
                              : 'Full administrative control over scrapers, sources, and user privileges.')}
                        </p>
                      </div>
                    ) : (
                      <div>
                        <p className="font-extrabold text-slate-900 text-sm">
                          {language === 'km' ? 'សិស្សចង់ដាក់ពាក្យស្នើសុំ?' : 'Students: Looking to Apply for Work or Jobs?'}
                        </p>
                        <p className="text-[0.75rem] text-slate-600">
                          {language === 'km'
                            ? 'សូមបង្កើតគណនីជាសិស្ស (Student) ដើម្បីជ្រើសរើសកាតការងារ ឬកិច្ចការសាលា ហើយដាក់ពាក្យស្នើសុំភ្លាមៗ។'
                            : 'Students must register to create an account and select a card to apply. Teachers and staff can create listings in their dashboards.'}
                        </p>
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex items-center space-x-2 shrink-0">
                  {currentUser ? (
                    currentUser.role === 'teacher' ? (
                      <>
                        <button
                          onClick={() => setShowTeacherCardModal(true)}
                          className="px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded-2xl text-xs font-bold shadow-sm flex items-center space-x-1.5 transition-all"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>{language === 'km' ? 'បង្កើតកាតកិច្ចការសាលា' : 'Create School Work Card'}</span>
                        </button>
                        <Link
                          href="/teacher"
                          className="px-3.5 py-2 bg-white hover:bg-slate-50 text-slate-800 border border-slate-200 rounded-2xl text-xs font-bold transition-colors"
                        >
                          {language === 'km' ? 'ផ្ទាំងគ្រប់គ្រងគ្រូ' : 'Teacher Dashboard'}
                        </Link>
                      </>
                    ) : currentUser.role === 'staff' ? (
                      <>
                        <button
                          onClick={() => setShowStaffPostModal(true)}
                          className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-2xl text-xs font-bold shadow-sm flex items-center space-x-1.5 transition-all"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>{language === 'km' ? 'ផ្សព្វផ្សាយឱកាសផ្លូវការ' : 'Post Verified Opportunity'}</span>
                        </button>
                        <Link
                          href="/staff"
                          className="px-3.5 py-2 bg-white hover:bg-slate-50 text-slate-800 border border-slate-200 rounded-2xl text-xs font-bold transition-colors"
                        >
                          {language === 'km' ? 'ផ្ទាំងគ្រប់គ្រងបុគ្គលិក' : 'Staff Dashboard'}
                        </Link>
                      </>
                    ) : (
                      <button
                        onClick={scrollToCatalog}
                        className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-2xl text-xs font-bold shadow-sm transition-all flex items-center space-x-1"
                      >
                        <span>{language === 'km' ? 'ជ្រើសរើសឱកាសខាងក្រោម' : 'Select Cards Below'}</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    )
                  ) : (
                    <>
                      <Link
                        href="/login?mode=register&role=student"
                        className="px-4 py-2 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white rounded-2xl text-xs font-bold shadow-sm flex items-center space-x-1.5 transition-all"
                      >
                        <UserCheck className="w-3.5 h-3.5" />
                        <span>{language === 'km' ? 'ចុះឈ្មោះជាសិស្ស' : 'Register as Student'}</span>
                      </Link>
                      <Link
                        href="/login?mode=signin"
                        className="px-3.5 py-2 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 rounded-2xl text-xs font-bold transition-colors"
                      >
                        {language === 'km' ? 'ចូលគណនី' : 'Sign In'}
                      </Link>
                    </>
                  )}
                </div>
              </div>
            </div>

            {/* Core Architectural Pillars & Features */}
            <PlatformFeaturesSection language={language} />

            {/* 3-Step Student Roadmap */}
            <HowItWorksSection language={language} onExploreClick={scrollToCatalog} />

            {/* 4. Opportunities Catalog & Work List Down */}
            <div id="work-catalog" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 scroll-mt-16">
              <div className="flex flex-col lg:flex-row gap-8 items-start">
                {/* Faceted Filter Sidebar */}
                <FilterSidebar
                  filters={filters}
                  setFilters={setFilters}
                  onReset={handleResetFilters}
                  language={language}
                  canMatch={canMatch}
                />

                {/* Opportunities Grid & Results */}
                <div className="flex-1 w-full space-y-4">
                  {/* Result Status Bar */}
                  <div className="flex items-center justify-between pb-3 border-b border-slate-200/80">
                    <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-600 font-semibold">
                      <span>
                        {language === 'km' ? 'បង្ហាញ' : 'Showing'}{' '}
                        <strong className="text-slate-900 font-extrabold">{opportunities.length}</strong>{' '}
                        {hasMore && (
                          <>
                            {language === 'km' ? 'ក្នុងចំណោម' : 'of'}{' '}
                            <strong className="text-slate-900 font-extrabold">{totalMatching}</strong>{' '}
                          </>
                        )}
                        {language === 'km' ? 'ឱកាស' : 'listings'}
                      </span>

                      {filters.locationType !== 'all' && (
                        <span className="inline-flex items-center space-x-1 px-2.5 py-0.5 rounded-full bg-blue-100/80 text-blue-800 text-[0.75rem] font-bold">
                          <span>
                            {filters.locationType === 'local'
                              ? language === 'km'
                                ? 'កម្ពុជា'
                                : 'Cambodia'
                              : language === 'km'
                              ? 'ក្រៅប្រទេស'
                              : 'Overseas'}
                          </span>
                          <button
                            onClick={() => setFilters(prev => ({ ...prev, locationType: 'all' }))}
                            className="hover:text-blue-950"
                          >
                            <X className="w-3 h-3 ml-0.5" />
                          </button>
                        </span>
                      )}

                      {filters.category !== 'all' && (
                        <span className="inline-flex items-center space-x-1 px-2.5 py-0.5 rounded-full bg-slate-200/80 text-slate-800 text-[0.75rem] font-bold capitalize">
                          <span>
                            {categoryLabel(filters.category, language)}
                          </span>
                          <button
                            onClick={() => setFilters(prev => ({ ...prev, category: 'all' }))}
                            className="hover:text-slate-950"
                          >
                            <X className="w-3 h-3 ml-0.5" />
                          </button>
                        </span>
                      )}

                      {filters.searchQuery && (
                        <span className="inline-flex items-center space-x-1 px-2.5 py-0.5 rounded-full bg-indigo-100/80 text-indigo-800 text-[0.75rem] font-bold">
                          <span>&quot;{filters.searchQuery}&quot;</span>
                          <button
                            onClick={clearSearch}
                            className="hover:text-indigo-950"
                          >
                            <X className="w-3 h-3 ml-0.5" />
                          </button>
                        </span>
                      )}

                      {filters.highMatchOnly && (
                        <span className="inline-flex items-center space-x-1 px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[0.75rem] font-bold">
                          <span>{language === 'km' ? `ត្រូវគ្នា ${HIGH_MATCH_THRESHOLD}%+` : `${HIGH_MATCH_THRESHOLD}%+ Match`}</span>
                          <button
                            onClick={() => setFilters(prev => ({ ...prev, highMatchOnly: false }))}
                            className="hover:text-emerald-950"
                            aria-label={t('Remove match filter', 'លុបតម្រងការផ្គូផ្គង')}
                          >
                            <X className="w-3 h-3 ml-0.5" />
                          </button>
                        </span>
                      )}
                    </div>

                    <button
                      onClick={() => loadOpportunities(true)}
                      className="p-2 text-slate-500 hover:text-blue-600 rounded-xl hover:bg-white border border-transparent hover:border-slate-200 transition-all shadow-xs"
                      title={language === 'km' ? 'ធ្វើសមកាលកម្មទិន្នន័យ' : 'Sync listings'}
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-blue-600' : ''}`} />
                    </button>
                  </div>

                  {/* Grid of Opportunity Cards */}
                  {opportunities.length === 0 ? (
                    <motion.div
                      initial={{ opacity: 0, scale: 0.98 }}
                      animate={{ opacity: 1, scale: 1 }}
                      className="bg-white rounded-3xl border border-dashed border-slate-300 p-12 text-center space-y-3"
                    >
                      <div className="w-12 h-12 rounded-2xl bg-slate-100 flex items-center justify-center text-slate-400 mx-auto">
                        <Compass className="w-6 h-6" />
                      </div>
                      <h3 className="text-base font-bold text-slate-800">
                        {language === 'km' ? 'រកមិនឃើញឱកាសដែលត្រូវគ្នានឹងការស្វែងរកទេ' : 'No matching opportunities found'}
                      </h3>
                      <p className="text-xs text-slate-500 max-w-sm mx-auto">
                        {language === 'km'
                          ? 'សូមសាកល្បងពង្រីកពាក្យគន្លឹះស្វែងរក ឬកំណត់តម្រងឡើងវិញនៅក្នុងផ្ទាំងចំហៀង។'
                          : 'Try broadening your search keywords or resetting specific filters in the sidebar.'}
                      </p>
                      <button
                        onClick={handleResetFilters}
                        className="px-4 py-2 text-xs font-bold rounded-2xl bg-blue-600 text-white hover:bg-blue-700 transition-colors shadow-xs"
                      >
                        {language === 'km' ? 'កំណត់តម្រងឡើងវិញ' : 'Reset All Filters'}
                      </button>
                    </motion.div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {opportunities.map(opp => (
                        <OpportunityCard
                          key={opp.id}
                          opportunity={opp}
                          onSelect={setSelectedOpportunity}
                          onToggleBookmark={handleToggleBookmark}
                          onTrack={(o) => {
                            handleUpdateStatus(o.id, 'saved');
                            setCurrentView('tracker');
                          }}
                          onApply={handleInitiateApply}
                          isApplied={trackers[opp.id] === 'applied'}
                          language={language}
                        />
                      ))}
                    </div>
                  )}

                  {hasMore && (
                    <div className="pt-2 flex flex-col items-center space-y-1.5">
                      <button
                        onClick={loadMore}
                        disabled={loadingMore}
                        className="px-5 py-2.5 rounded-2xl bg-white border border-slate-200 hover:border-blue-300 hover:bg-blue-50 text-slate-800 text-xs font-bold shadow-xs transition-colors disabled:opacity-60"
                      >
                        {loadingMore
                          ? language === 'km' ? 'កំពុងផ្ទុក…' : 'Loading…'
                          : language === 'km'
                          ? `បង្ហាញបន្ថែម (${Math.min(CATALOGUE_PAGE_SIZE, totalMatching - opportunities.length)})`
                          : `Load ${Math.min(CATALOGUE_PAGE_SIZE, totalMatching - opportunities.length)} more`}
                      </button>
                      <span className="text-[0.75rem] text-slate-400">
                        {opportunities.length} / {totalMatching}
                      </span>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Frequently Asked Questions */}
            <FaqSection language={language} />

            {/* Final Call to Action */}
            <CtaSection
              language={language}
              currentUser={currentUser}
              onExploreClick={scrollToCatalog}
            />
          </main>
        )}
      </AnimatePresence>

      {/* Details & Tracker Modal */}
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

      {/* Auth Prompt Modal (For Unauthenticated Users) */}
      <AuthPromptModal
        isOpen={showAuthPrompt}
        onClose={() => setShowAuthPrompt(false)}
        opportunity={targetApplyOpportunity}
      />

      {/* Student Direct Application Modal */}
      <StudentApplyModal
        isOpen={showApplyModal}
        onClose={() => setShowApplyModal(false)}
        opportunity={targetApplyOpportunity}
        currentUser={currentUser}
        onApplicationSubmitted={handleApplicationSubmitted}
      />

      {/* Teacher Opportunity / School Work Modal */}
      <TeacherPostCardModal
        isOpen={showTeacherCardModal}
        onClose={() => setShowTeacherCardModal(false)}
        onCardCreated={handleCardCreated}
      />

      {/* Staff Opportunity Modal */}
      <StaffPostModal
        isOpen={showStaffPostModal}
        onClose={() => setShowStaffPostModal(false)}
        onAddOpportunity={handleCardCreated}
      />

      {/* Comprehensive Multi-Column Footer */}
      <Footer
        language={language}
        onLanguageToggle={toggleLanguage}
      />
    </div>
  );
}
