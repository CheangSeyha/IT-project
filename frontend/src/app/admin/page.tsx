'use client';

import React, { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Database,
  LayoutDashboard,
  Server,
  ShieldCheck,
  BarChart3,
  FileText,
  Play,
  CheckCircle2,
  RefreshCw,
  Plus,
  ArrowLeft,
  Search,
  ExternalLink,
  Trash2,
  Check,
  MapPin,
  Globe,
  Bell,
  Users,
  Radar,
  Menu,
  X,
  LogOut,
  Pencil,
  PauseCircle,
  PlayCircle,
  Lock,
  UserPlus,
  Share2,
  GraduationCap,
  Briefcase,
  Building2,
  UserCheck,
  ClipboardCheck,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  ScraperSource,
  ScraperLog,
  Opportunity,
  NotificationItem,
  User,
  UserRole,
  ScraperSourceInput,
  ScheduleStatus,
  ReviewQueueItem,
} from '@/types';
import {
  getStoredUser,
  logoutUser,
  fetchScraperSources,
  fetchScraperLogs,
  fetchOpportunities,
  fetchNotifications,
  fetchAdminUsers,
  updateUserRole,
  fetchRoleRequests,
  RoleRequestDecision,
  fetchPostReviewQueue,
  PostReviewDecision,
  adminDeleteUser,
  createScraperSource,
  updateScraperSource,
  deleteScraperSource,
  triggerScraperSource,
  fetchScheduleStatus,
  updateOpportunity,
  deleteOpportunity,
} from '@/services/api';
import { AddSourceModal } from '@/components/AddSourceModal';
import { RoleGuard } from '@/components/RoleGuard';
import { AdminAddOpportunityModal } from '@/components/AdminAddOpportunityModal';
import { ManualRetrieveModal } from '@/components/ManualRetrieveModal';
import { AdminAddUserModal } from '@/components/AdminAddUserModal';
import { NotificationDropdown } from '@/components/NotificationDropdown';
import { StaffAnalyticsView } from '@/components/StaffAnalyticsView';
import { AdminRoleRequests } from '@/components/AdminRoleRequests';
import { AdminPostReviews } from '@/components/AdminPostReviews';
import { SourceScheduleControl } from '@/components/SourceScheduleControl';
import type { ScheduleMode } from '@/lib/schedule';

type AdminTab = 'overview' | 'reviews' | 'requests' | 'data' | 'sources' | 'users' | 'analytics' | 'logs';
const ADMIN_TABS: AdminTab[] = ['overview', 'reviews', 'requests', 'data', 'sources', 'users', 'analytics', 'logs'];

const TAB_META: Record<AdminTab, { title: string; subtitle: string }> = {
  overview: {
    title: 'System Health & Crawl Metrics',
    subtitle: 'Centralized snapshot of opportunities, multi-platform sources, and ecosystem users',
  },
  reviews: {
    title: 'Post Reviews',
    subtitle: 'Posts from teachers and career staff. Students and the public only see them after you approve; a rejection needs a reason.',
  },
  requests: {
    title: 'Account Requests',
    subtitle: 'People who signed up as teacher or career staff. They stay students until you approve; both answers are emailed to them.',
  },
  data: {
    title: 'Centralized Opportunity Data',
    subtitle: 'Add, edit, verify, and filter internships, scholarships, job careers, and academic listings',
  },
  sources: {
    title: 'Sources & Manual Retrieval',
    subtitle: 'Centralized social media, job platforms, scholarship portals, and manual URL retrieval',
  },
  users: {
    title: 'User Roles & RBAC',
    subtitle: 'List and manage all students, teachers, career staff, and administrators',
  },
  analytics: {
    title: 'Engagement & Search Intelligence',
    subtitle: 'Live metrics across student searches and bookmarks',
  },
  logs: {
    title: 'Ingestion & Retrieval Audit Logs',
    subtitle: 'History of manual retrievals, automated crawls, and deduplication checks',
  },
};

const CATEGORY_OPTIONS = [
  { id: 'all', label: 'All Categories' },
  { id: 'internship', label: 'Internship' },
  { id: 'scholarship', label: 'Scholarship' },
  { id: 'job', label: 'Job / Career' },
  { id: 'upskilling', label: 'Upskilling' },
  { id: 'school_work', label: 'School Work' },
];

const SOURCE_TYPE_OPTIONS = [
  { id: 'all', label: 'All Platforms' },
  { id: 'social_media', label: 'Social Media' },
  { id: 'job_platform', label: 'Job Platform' },
  { id: 'scholarship_portal', label: 'Scholarship Portal' },
  { id: 'university', label: 'University' },
  { id: 'government', label: 'Government / Embassy' },
];

function AdminPortal() {
  const router = useRouter();
  const [authChecked, setAuthChecked] = useState(false);
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [sources, setSources] = useState<ScraperSource[]>([]);
  const [logs, setLogs] = useState<ScraperLog[]>([]);
  const [scheduleStatus, setScheduleStatus] = useState<ScheduleStatus | null>(null);
  const [opportunities, setOpportunities] = useState<Opportunity[]>([]);
  const [usersList, setUsersList] = useState<User[]>([]);
  const [roleRequests, setRoleRequests] = useState<User[] | null>(null);
  const [requestsError, setRequestsError] = useState<string | null>(null);
  const [postReviews, setPostReviews] = useState<ReviewQueueItem[] | null>(null);
  const [reviewsError, setReviewsError] = useState<string | null>(null);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);

  const [runningId, setRunningId] = useState<number | null>(null);
  const [loadingData, setLoadingData] = useState(false);

  // Modals
  const [showAddSourceModal, setShowAddSourceModal] = useState(false);
  const [showAddDataModal, setShowAddDataModal] = useState(false);
  const [editingOpp, setEditingOpp] = useState<Opportunity | null>(null);
  const [showManualRetrieveModal, setShowManualRetrieveModal] = useState(false);
  const [showAddUserModal, setShowAddUserModal] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);

  // Filters: Data tab
  const [dataSearch, setDataSearch] = useState('');
  const [dataCategoryFilter, setDataCategoryFilter] = useState('all');
  const [dataStatusFilter, setDataStatusFilter] = useState<'all' | 'verified' | 'pending'>('all');
  const [dataScopeFilter, setDataScopeFilter] = useState<'all' | 'local' | 'international'>('all');

  // Filters: Sources tab
  const [searchSource, setSearchSource] = useState('');
  const [sourceCategoryFilter, setSourceCategoryFilter] = useState('all');
  const [sourceTypeFilter, setSourceTypeFilter] = useState('all');

  // Filters: Users tab
  const [searchUser, setSearchUser] = useState('');
  const [roleFilter, setRoleFilter] = useState<'all' | UserRole>('all');

  const loadData = async () => {
    setLoadingData(true);
    try {
      const [srcs, lgs, opps, notifs, usrs, reqs, revs] = await Promise.allSettled([
        fetchScraperSources(),
        fetchScraperLogs(),
        fetchOpportunities(),
        fetchNotifications(),
        fetchAdminUsers(),
        fetchRoleRequests(),
        fetchPostReviewQueue(),
      ]);
      fetchScheduleStatus().then(setScheduleStatus).catch(() => setScheduleStatus(null));

      if (srcs.status === 'fulfilled') setSources(srcs.value);
      if (lgs.status === 'fulfilled') setLogs(lgs.value);
      if (opps.status === 'fulfilled') setOpportunities(opps.value.items || []);
      if (notifs.status === 'fulfilled') setNotifications(notifs.value);
      if (usrs.status === 'fulfilled') setUsersList(usrs.value);
      if (reqs.status === 'fulfilled') {
        setRoleRequests(reqs.value);
        setRequestsError(null);
      } else {
        setRequestsError(reqs.reason instanceof Error ? reqs.reason.message : 'Failed to load account requests');
      }
      if (revs.status === 'fulfilled') {
        setPostReviews(revs.value);
        setReviewsError(null);
      } else {
        setReviewsError(revs.reason instanceof Error ? revs.reason.message : 'Failed to load posts waiting for review');
      }
    } catch (e) {
      console.error('Failed to load admin data', e);
    } finally {
      setLoadingData(false);
    }
  };

  useEffect(() => {
    const user = getStoredUser();
    setCurrentUser(user);
    setAuthChecked(true);
    // /admin?tab=requests opens a tab directly (used by links and notifications).
    const wanted = new URLSearchParams(window.location.search).get('tab') as AdminTab | null;
    if (wanted && ADMIN_TABS.includes(wanted)) setActiveTab(wanted);
    if (user && user.role === 'admin') {
      loadData();
    }
  }, []);

  const handleSignOut = () => {
    logoutUser();
    setCurrentUser(null);
    router.push('/login');
  };

  // User Role Management
  const handleRoleChange = async (userId: number, newRole: UserRole) => {
    try {
      const updated = await updateUserRole(userId, newRole);
      setUsersList((prev) => prev.map((u) => (u.id === userId ? updated : u)));
      // Any role change also settles a pending request on the server.
      setRoleRequests((prev) => prev?.filter((u) => u.id !== userId) ?? prev);
      toast.success(`Role updated to ${newRole.toUpperCase()}`);
    } catch (err) {
      toast.error(err instanceof Error && err.message ? err.message : 'Failed to update user role');
    }
  };

  const handleRoleRequestDecided = (userId: number, decision: RoleRequestDecision) => {
    setRoleRequests((prev) => prev?.filter((u) => u.id !== userId) ?? prev);
    setUsersList((prev) =>
      prev.map((u) =>
        u.id === userId
          ? { ...u, role: decision === 'approve' && u.requested_role ? u.requested_role : u.role, requested_role: null }
          : u
      )
    );
    setNotifications((prev) => prev.filter((n) => n.type !== 'request'));
  };

  const handlePostReviewed = async (id: number, decision: PostReviewDecision) => {
    setPostReviews((prev) => prev?.filter((p) => p.id !== id) ?? prev);
    setNotifications((prev) => prev.filter((n) => n.type !== 'review'));
    if (decision === 'approve') {
      // The approved post is now part of the catalogue: refresh the data tab and counts.
      try {
        setOpportunities((await fetchOpportunities()).items || []);
      } catch {
        /* the Refresh button can load it later */
      }
    }
  };

  const handleDeleteUser = async (user: User) => {
    if (currentUser && user.id === currentUser.id) {
      toast.error('You cannot delete your active admin session');
      return;
    }
    try {
      await adminDeleteUser(user.id);
      setUsersList((prev) => prev.filter((u) => u.id !== user.id));
      setRoleRequests((prev) => prev?.filter((u) => u.id !== user.id) ?? prev);
      toast.success(`Removed user ${user.full_name}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to delete user');
    }
  };

  // Source Actions
  const handleTriggerScraper = async (id: number) => {
    setRunningId(id);
    try {
      const newLog = await triggerScraperSource(id);
      setLogs((prev) => [newLog, ...prev]);
      const [newSrcs, newOpps] = await Promise.all([fetchScraperSources(), fetchOpportunities()]);
      setSources(newSrcs);
      setOpportunities(newOpps.items || []);
      toast.success('Manual Source Retrieval Complete', {
        description: `Found ${newLog.items_found} item • ${newLog.new_items} new centralized • ${newLog.duplicates} duplicate skipped.`,
      });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to retrieve from source');
    } finally {
      setRunningId(null);
    }
  };

  const handleRunAllScrapers = async () => {
    setRunningId(-1);
    try {
      for (const s of sources.filter((src) => src.status === 'active')) {
        await triggerScraperSource(s.id).catch(() => {});
      }
      await loadData();
      toast.success('All active centralized sources synced');
    } catch {
      toast.error('Failed to sync all sources');
    } finally {
      setRunningId(null);
    }
  };

  const handleAddSource = async (source: ScraperSourceInput) => {
    const created = await createScraperSource(source);
    setSources((prev) => [...prev, created]);
    toast.success('Centralized source registered');
  };

  const handleToggleSourceStatus = async (src: ScraperSource) => {
    const nextStatus = src.status === 'active' ? 'paused' : 'active';
    try {
      const updated = await updateScraperSource(src.id, { status: nextStatus });
      setSources((prev) => prev.map((s) => (s.id === src.id ? updated : s)));
      toast.success(`${src.name} ${nextStatus === 'active' ? 'activated' : 'paused'}`);
    } catch {
      toast.error('Failed to update source status');
    }
  };

  // Scheduled or manual retrieval (docs/testing/scheduled-retrieval-test-plan.md).
  const handleScheduleChange = async (
    src: ScraperSource,
    change: { schedule_mode: ScheduleMode; schedule_interval?: string }
  ) => {
    try {
      const updated = await updateScraperSource(src.id, change);
      setSources((prev) => prev.map((s) => (s.id === src.id ? updated : s)));
      toast.success(
        change.schedule_mode === 'manual'
          ? `${src.name}: retrieved only when you click Retrieve`
          : `${src.name}: retrieved automatically (${(change.schedule_interval ?? src.schedule_interval).toLowerCase()})`
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to change the schedule');
      throw err;
    }
  };

  const handleDeleteSource = async (src: ScraperSource) => {
    try {
      await deleteScraperSource(src.id);
      setSources((prev) => prev.filter((s) => s.id !== src.id));
      toast.success(`Removed source: ${src.name}`);
    } catch {
      toast.error('Failed to remove source');
    }
  };

  // Opportunity Data Actions
  const handleOpportunitySaved = (opp: Opportunity, isEdit: boolean) => {
    if (isEdit) {
      setOpportunities((prev) => prev.map((o) => (o.id === opp.id ? opp : o)));
    } else {
      setOpportunities((prev) => [opp, ...prev]);
    }
  };

  const handleToggleVerify = async (id: number) => {
    const opp = opportunities.find((o) => o.id === id);
    if (!opp) return;
    const newStatus = !opp.is_verified;
    setOpportunities((prev) => prev.map((o) => (o.id === id ? { ...o, is_verified: newStatus } : o)));
    try {
      await updateOpportunity(id, { is_verified: newStatus });
      toast.success(newStatus ? 'Listing verified & published' : 'Verification badge revoked');
    } catch {
      toast.error('Failed to update verification status');
    }
  };

  const handleDeleteOpportunity = async (id: number) => {
    setOpportunities((prev) => prev.filter((opp) => opp.id !== id));
    try {
      await deleteOpportunity(id);
      toast.success('Opportunity removed from centralized database');
    } catch {
      toast.error('Failed to delete opportunity');
    }
  };

  // Derived metrics & filtered lists
  const activeSourcesCount = sources.filter((s) => s.status === 'active').length;
  const totalScraped = sources.reduce((acc, s) => acc + s.items_scraped_total, 0);
  const unreadCount = notifications.filter((n) => !n.read).length;

  const userCounts = useMemo(() => {
    return {
      all: usersList.length,
      student: usersList.filter((u) => u.role === 'student').length,
      teacher: usersList.filter((u) => u.role === 'teacher').length,
      staff: usersList.filter((u) => u.role === 'staff').length,
      admin: usersList.filter((u) => u.role === 'admin').length,
      public: usersList.filter((u) => u.role === 'public').length,
    };
  }, [usersList]);

  const filteredUsers = useMemo(() => {
    const q = searchUser.toLowerCase();
    return usersList.filter((u) => {
      const matchesRole = roleFilter === 'all' || u.role === roleFilter;
      const matchesSearch =
        !q ||
        u.full_name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        (u.field_of_study || '').toLowerCase().includes(q);
      return matchesRole && matchesSearch;
    });
  }, [usersList, roleFilter, searchUser]);

  const filteredSources = useMemo(() => {
    const q = searchSource.toLowerCase();
    return sources.filter((s) => {
      const matchesCat = sourceCategoryFilter === 'all' || s.category === sourceCategoryFilter;
      const matchesType = sourceTypeFilter === 'all' || s.source_type === sourceTypeFilter;
      const matchesQuery =
        !q ||
        s.name.toLowerCase().includes(q) ||
        s.target_url.toLowerCase().includes(q) ||
        (s.platform_name || '').toLowerCase().includes(q);
      return matchesCat && matchesType && matchesQuery;
    });
  }, [sources, sourceCategoryFilter, sourceTypeFilter, searchSource]);

  const filteredOpportunities = useMemo(() => {
    const q = dataSearch.toLowerCase();
    return opportunities.filter((opp) => {
      const matchesCat = dataCategoryFilter === 'all' || opp.category === dataCategoryFilter;
      const matchesScope = dataScopeFilter === 'all' || opp.location_type === dataScopeFilter;
      const matchesStatus =
        dataStatusFilter === 'all' ||
        (dataStatusFilter === 'verified' ? opp.is_verified : !opp.is_verified);
      const matchesQuery =
        !q ||
        opp.title.toLowerCase().includes(q) ||
        opp.organization.toLowerCase().includes(q) ||
        opp.source_name.toLowerCase().includes(q);
      return matchesCat && matchesScope && matchesStatus && matchesQuery;
    });
  }, [opportunities, dataCategoryFilter, dataScopeFilter, dataStatusFilter, dataSearch]);

  const navItems: { id: AdminTab; label: string; icon: React.ComponentType<{ className?: string }>; badge?: number }[] = [
    { id: 'overview', label: 'Overview & KPIs', icon: LayoutDashboard },
    { id: 'reviews', label: 'Post Reviews', icon: ClipboardCheck, badge: postReviews?.length || undefined },
    { id: 'requests', label: 'Account Requests', icon: UserCheck, badge: roleRequests?.length || undefined },
    { id: 'data', label: 'Centralized Data', icon: Database, badge: opportunities.length },
    { id: 'sources', label: 'Sources & Retrieval', icon: Radar, badge: sources.length },
    { id: 'users', label: 'User Roles & RBAC', icon: Users, badge: usersList.length },
    { id: 'analytics', label: 'Search Analytics', icon: BarChart3 },
    { id: 'logs', label: 'Ingestion Logs', icon: FileText },
  ];

  // Auth Guard Loading / Restricted View
  if (!authChecked) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <div className="w-7 h-7 rounded-full border-2 border-blue-600 border-t-transparent animate-spin" />
      </div>
    );
  }

  if (!currentUser || currentUser.role !== 'admin') {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4 font-sans text-slate-900">
        <div className="max-w-md w-full bg-white rounded-3xl border border-slate-200 shadow-xl p-8 text-center space-y-5">
          <div className="w-14 h-14 rounded-2xl bg-rose-50 text-rose-600 border border-rose-200/80 flex items-center justify-center mx-auto">
            <Lock className="w-6 h-6" />
          </div>
          <div className="space-y-1.5">
            <h1 className="text-lg font-black text-slate-900">Administrator Access Required</h1>
            <p className="text-xs text-slate-500 leading-relaxed">
              {currentUser
                ? `You are currently signed in as ${currentUser.full_name} (${currentUser.role.toUpperCase()}). Please sign in with an Administrator account to manage centralized sources, data, and users.`
                : 'Please sign in with an Administrator account to access the OpportunityHub Admin Console.'}
            </p>
          </div>
          <div className="flex flex-col sm:flex-row gap-2.5 pt-2">
            <Link
              href="/login?redirect=/admin"
              className="flex-1 py-2.5 px-4 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold transition-colors"
            >
              Sign In as Admin
            </Link>
            <Link
              href="/"
              className="flex-1 py-2.5 px-4 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold transition-colors"
            >
              Return to Catalog
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const getSourceTypeBadge = (type: string) => {
    switch (type) {
      case 'social_media':
        return { label: 'Social Media', cls: 'bg-pink-50 text-pink-700 border-pink-200/80', icon: Share2 };
      case 'job_platform':
        return { label: 'Job Platform', cls: 'bg-blue-50 text-blue-700 border-blue-200/80', icon: Briefcase };
      case 'scholarship_portal':
        return { label: 'Scholarship', cls: 'bg-amber-50 text-amber-800 border-amber-200/80', icon: GraduationCap };
      case 'university':
        return { label: 'University', cls: 'bg-purple-50 text-purple-700 border-purple-200/80', icon: Building2 };
      case 'government':
        return { label: 'Gov / Embassy', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200/80', icon: ShieldCheck };
      default:
        return { label: 'Web Portal', cls: 'bg-slate-100 text-slate-700 border-slate-200', icon: Globe };
    }
  };

  const renderSidebarContent = () => (
    <div className="flex flex-col justify-between h-full">
      <div>
        {/* Brand Header */}
        <div className="px-5 h-16 border-b border-slate-800/90 flex items-center justify-between">
          <Link href="/admin" className="flex items-center space-x-2.5">
            <div className="w-8 h-8 rounded-xl bg-blue-500 flex items-center justify-center text-white shadow-md">
              <Database className="w-4 h-4" />
            </div>
            <div>
              <span className="font-extrabold text-sm text-white tracking-tight block leading-none">
                OppHub Console
              </span>
              <span className="text-[10px] text-slate-400 font-medium">Centralized Admin</span>
            </div>
          </Link>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="lg:hidden p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Navigation Sections */}
        <div className="p-3 space-y-1">
          <p className="px-3 pt-2 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-500">
            Management
          </p>
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => {
                  setActiveTab(item.id);
                  setMobileMenuOpen(false);
                }}
                className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-semibold transition-all ${
                  isActive
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'text-slate-400 hover:text-white hover:bg-slate-800/80'
                }`}
              >
                <span className="flex items-center space-x-2.5">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </span>
                {item.badge !== undefined && (
                  <span
                    className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold ${
                      isActive ? 'bg-white/20 text-white' : 'bg-slate-800 text-slate-400'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Admin Profile & Portal Links */}
      <div className="p-3 border-t border-slate-800/90 space-y-2">
        <div className="px-3 py-2.5 rounded-xl bg-slate-800/70 border border-slate-700/60 flex items-center space-x-2.5">
          <div className="w-8 h-8 rounded-full bg-blue-500 text-white flex items-center justify-center font-bold text-xs shrink-0">
            {currentUser.full_name.charAt(0).toUpperCase()}
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-bold text-white truncate">{currentUser.full_name}</p>
            <p className="text-[10px] text-slate-400 truncate">{currentUser.email}</p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          <Link
            href="/"
            className="flex items-center justify-center space-x-1.5 text-[11px] font-semibold text-slate-300 hover:text-white bg-slate-800/80 hover:bg-slate-800 px-2.5 py-2 rounded-xl transition-colors border border-slate-700/50"
          >
            <ArrowLeft className="w-3 h-3" />
            <span>Catalog</span>
          </Link>
          <button
            type="button"
            onClick={handleSignOut}
            className="flex items-center justify-center space-x-1.5 text-[11px] font-semibold text-rose-300 hover:text-white bg-slate-800/80 hover:bg-rose-600/80 px-2.5 py-2 rounded-xl transition-colors border border-slate-700/50"
          >
            <LogOut className="w-3 h-3" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50 flex text-slate-900 font-sans">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 bg-slate-900 text-slate-300 flex-col shrink-0 border-r border-slate-800 sticky top-0 h-screen">
        {renderSidebarContent()}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative w-72 max-w-[85vw] bg-slate-900 text-slate-300 flex flex-col h-full z-10 shadow-2xl">
            {renderSidebarContent()}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Rebuilt Sticky Header */}
        <header className="sticky top-0 z-30 bg-white/90 backdrop-blur-xl border-b border-slate-200/80 px-3 sm:px-6 h-16 flex items-center justify-between gap-2 sm:gap-3">
          <div className="flex items-center space-x-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700"
              aria-label="Open menu"
            >
              <Menu className="w-4 h-4" />
            </button>

            <div className="min-w-0">
              <div className="flex items-center space-x-1.5 text-[11px] text-slate-400 font-medium">
                <span>Admin</span>
                <span>/</span>
                <span className="text-slate-700 font-semibold capitalize">{activeTab}</span>
              </div>
              <h1 className="text-sm sm:text-base font-extrabold text-slate-900 truncate">
                {TAB_META[activeTab].title}
              </h1>
            </div>
          </div>

          <div className="flex items-center space-x-1.5 sm:space-x-2 shrink-0">
            {/* Active Sources Indicator */}
            <div className="hidden xl:flex items-center space-x-1.5 px-2.5 py-1.5 bg-emerald-50 text-emerald-700 border border-emerald-200/80 rounded-xl text-[11px] font-bold">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              <span>{activeSourcesCount} Active Sources</span>
            </div>

            {/* Primary Admin Actions */}
            <button
              type="button"
              onClick={() => {
                setEditingOpp(null);
                setShowAddDataModal(true);
              }}
              className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold flex items-center space-x-1.5 shadow-xs transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Add Data</span>
            </button>

            <button
              type="button"
              onClick={() => setShowManualRetrieveModal(true)}
              className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold flex items-center space-x-1.5 shadow-xs transition-colors"
            >
              <Radar className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Retrieve Source</span>
            </button>

            {/* Notifications */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setShowNotifications(!showNotifications)}
                className="p-2 bg-white hover:bg-slate-50 text-slate-600 hover:text-slate-900 border border-slate-200/80 rounded-xl transition-colors relative"
                title="System Notifications"
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="w-2 h-2 bg-blue-600 rounded-full absolute top-1.5 right-1.5" />
                )}
              </button>

              <NotificationDropdown
                notifications={notifications}
                isOpen={showNotifications}
                onClose={() => setShowNotifications(false)}
                onMarkAllAsRead={() =>
                  setNotifications((prev) => prev.map((n) => ({ ...n, read: true })))
                }
                onSelectNotification={(item) => {
                  setShowNotifications(false);
                  setActiveTab(item.type === 'request' ? 'requests' : item.type === 'review' ? 'reviews' : 'logs');
                }}
              />
            </div>

            <button
              type="button"
              onClick={loadData}
              disabled={loadingData}
              className="p-2 bg-white hover:bg-slate-50 text-slate-600 hover:text-slate-900 border border-slate-200/80 rounded-xl transition-colors"
              title="Refresh Data"
            >
              <RefreshCw className={`w-4 h-4 ${loadingData ? 'animate-spin text-blue-600' : ''}`} />
            </button>
          </div>
        </header>

        {/* Subheader Context Strip */}
        <div className="px-4 sm:px-6 py-2.5 bg-white/60 border-b border-slate-200/60 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
          <span>{TAB_META[activeTab].subtitle}</span>
          {activeTab === 'sources' && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setShowAddSourceModal(true)}
                className="px-3 py-1 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 rounded-lg font-bold flex items-center space-x-1"
              >
                <Plus className="w-3.5 h-3.5 text-blue-600" />
                <span>Register Source</span>
              </button>
              <button
                type="button"
                onClick={handleRunAllScrapers}
                disabled={runningId === -1}
                className="px-3 py-1 bg-slate-900 hover:bg-slate-800 text-white rounded-lg font-bold flex items-center space-x-1 disabled:opacity-50"
              >
                <RefreshCw className={`w-3 h-3 ${runningId === -1 ? 'animate-spin' : ''}`} />
                <span>{runningId === -1 ? 'Syncing...' : 'Sync All Active'}</span>
              </button>
            </div>
          )}
        </div>

        {/* Main Workspace Body */}
        <main className="p-4 sm:p-6 space-y-6 flex-1">
          {/* TAB 1: OVERVIEW */}
          {activeTab === 'overview' && (
            <div className="space-y-6">
              {postReviews && postReviews.length > 0 && (
                <button
                  type="button"
                  onClick={() => setActiveTab('reviews')}
                  className="w-full p-4 rounded-2xl bg-amber-50 border border-amber-200 text-left flex items-center justify-between gap-3 hover:border-amber-400 transition-colors"
                >
                  <span className="flex items-center space-x-3">
                    <span className="w-9 h-9 rounded-xl bg-amber-500 text-white flex items-center justify-center shrink-0">
                      <ClipboardCheck className="w-4 h-4" />
                    </span>
                    <span>
                      <span className="block text-sm font-bold text-slate-900">
                        {postReviews.length} post{postReviews.length === 1 ? '' : 's'} waiting for review
                      </span>
                      <span className="block text-xs text-slate-600">
                        Students can&apos;t see these teacher and staff posts until you approve them.
                      </span>
                    </span>
                  </span>
                  <span className="text-xs font-bold text-amber-800 shrink-0">Review →</span>
                </button>
              )}

              {roleRequests && roleRequests.length > 0 && (
                <button
                  type="button"
                  onClick={() => setActiveTab('requests')}
                  className="w-full p-4 rounded-2xl bg-purple-50 border border-purple-200 text-left flex items-center justify-between gap-3 hover:border-purple-400 transition-colors"
                >
                  <span className="flex items-center space-x-3">
                    <span className="w-9 h-9 rounded-xl bg-purple-600 text-white flex items-center justify-center shrink-0">
                      <UserCheck className="w-4 h-4" />
                    </span>
                    <span>
                      <span className="block text-sm font-bold text-slate-900">
                        {roleRequests.length} account request{roleRequests.length === 1 ? '' : 's'} waiting
                      </span>
                      <span className="block text-xs text-slate-600">
                        Teachers and career staff can&apos;t post until you approve them.
                      </span>
                    </span>
                  </span>
                  <span className="text-xs font-bold text-purple-700 shrink-0">Review →</span>
                </button>
              )}

              {/* Top KPI Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-2xs">
                  <div className="flex items-center justify-between text-xs text-slate-500 font-semibold">
                    <span>Centralized Listings</span>
                    <Database className="w-4 h-4 text-blue-600" />
                  </div>
                  <span className="text-2xl font-black text-slate-900 mt-1.5 block">
                    {opportunities.length}
                  </span>
                  <span className="text-[11px] text-emerald-600 font-semibold mt-1 block">
                    {opportunities.filter((o) => o.is_verified).length} Verified •{' '}
                    {opportunities.filter((o) => !o.is_verified).length} Unverified
                  </span>
                </div>

                <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-2xs">
                  <div className="flex items-center justify-between text-xs text-slate-500 font-semibold">
                    <span>Researched Sources</span>
                    <Server className="w-4 h-4 text-indigo-600" />
                  </div>
                  <span className="text-2xl font-black text-indigo-600 mt-1.5 block">
                    {sources.length}
                  </span>
                  <span className="text-[11px] text-slate-500 font-medium mt-1 block">
                    {sources.filter((s) => s.source_type === 'social_media').length} Social Media •{' '}
                    {totalScraped} Items Ingested
                  </span>
                </div>

                <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-2xs">
                  <div className="flex items-center justify-between text-xs text-slate-500 font-semibold">
                    <span>Ecosystem Users</span>
                    <Users className="w-4 h-4 text-purple-600" />
                  </div>
                  <span className="text-2xl font-black text-slate-900 mt-1.5 block">
                    {userCounts.all}
                  </span>
                  <span className="text-[11px] text-slate-500 font-medium mt-1 block">
                    {userCounts.student} Students • {userCounts.teacher} Teachers • {userCounts.staff} Staff
                  </span>
                </div>

                <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-2xs">
                  <div className="flex items-center justify-between text-xs text-slate-500 font-semibold">
                    <span>Category Coverage</span>
                    <GraduationCap className="w-4 h-4 text-amber-600" />
                  </div>
                  <span className="text-2xl font-black text-amber-600 mt-1.5 block">
                    {opportunities.filter((o) => o.category === 'scholarship').length} /{' '}
                    {opportunities.filter((o) => o.category === 'internship').length}
                  </span>
                  <span className="text-[11px] text-slate-500 font-medium mt-1 block">
                    Scholarships / Internships •{' '}
                    {opportunities.filter((o) => o.category === 'job').length} Jobs
                  </span>
                </div>
              </div>

              {/* Quick Admin Workflows */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <button
                  type="button"
                  onClick={() => {
                    setEditingOpp(null);
                    setShowAddDataModal(true);
                  }}
                  className="p-5 rounded-2xl bg-white border border-slate-200/90 hover:border-blue-400 text-left transition-all shadow-2xs group"
                >
                  <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center mb-3 group-hover:scale-105 transition-transform">
                    <Plus className="w-5 h-5" />
                  </div>
                  <h3 className="text-sm font-bold text-slate-900">Add Opportunity Data</h3>
                  <p className="text-xs text-slate-500 mt-1">
                    Manually add a job career, internship, scholarship, or upskilling record into the catalog.
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setShowManualRetrieveModal(true)}
                  className="p-5 rounded-2xl bg-white border border-slate-200/90 hover:border-indigo-400 text-left transition-all shadow-2xs group"
                >
                  <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center mb-3 group-hover:scale-105 transition-transform">
                    <Radar className="w-5 h-5" />
                  </div>
                  <h3 className="text-sm font-bold text-slate-900">Retrieve Source Manually</h3>
                  <p className="text-xs text-slate-500 mt-1">
                    Extract & centralize postings directly from Facebook, Telegram, LinkedIn, or web portals.
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('users')}
                  className="p-5 rounded-2xl bg-white border border-slate-200/90 hover:border-purple-400 text-left transition-all shadow-2xs group"
                >
                  <div className="w-10 h-10 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center mb-3 group-hover:scale-105 transition-transform">
                    <Users className="w-5 h-5" />
                  </div>
                  <h3 className="text-sm font-bold text-slate-900">Manage Users & Roles</h3>
                  <p className="text-xs text-slate-500 mt-1">
                    Inspect all registered students, teachers, career staff, and assign RBAC privileges.
                  </p>
                </button>
              </div>

              {/* Centralized Sources Matrix */}
              <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100">
                  <div>
                    <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                      Centralized Multi-Platform Sources
                    </h3>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Researched social media channels, job portals, embassies, and universities
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab('sources')}
                    className="text-xs font-bold text-blue-600 hover:text-blue-800"
                  >
                    Manage All ({sources.length}) →
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
                  {sources.slice(0, 6).map((src) => {
                    const badge = getSourceTypeBadge(src.source_type);
                    return (
                      <div
                        key={src.id}
                        className="p-4 rounded-xl bg-slate-50/90 border border-slate-200/70 space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold border ${badge.cls}`}>
                            {src.platform_name} • {badge.label}
                          </span>
                          <span className="text-[10px] font-bold uppercase text-slate-500">
                            {src.category.replace('_', ' ')}
                          </span>
                        </div>
                        <p className="font-bold text-slate-900 truncate">{src.name}</p>
                        <div className="flex items-center justify-between text-[11px] text-slate-500">
                          <span>{src.items_scraped_total} centralized</span>
                          <span
                            className={`font-bold ${
                              src.status === 'active' ? 'text-emerald-600' : 'text-amber-600'
                            }`}
                          >
                            {src.status}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* POST REVIEWS (teacher/staff posts waiting for approval) */}
          {activeTab === 'reviews' && (
            <AdminPostReviews
              posts={postReviews}
              error={reviewsError}
              onRetry={loadData}
              onReviewed={handlePostReviewed}
            />
          )}

          {/* ACCOUNT REQUESTS (teacher/staff sign-ups waiting for approval) */}
          {activeTab === 'requests' && (
            <AdminRoleRequests
              requests={roleRequests}
              error={requestsError}
              onRetry={loadData}
              onDecided={handleRoleRequestDecided}
            />
          )}

          {/* TAB 2: CENTRALIZED DATA (ADD DATA + CATEGORY FILTERS + MODERATION) */}
          {activeTab === 'data' && (
            <div className="space-y-4">
              {/* Filter & Action Toolbar */}
              <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs p-4 space-y-3">
                <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
                  {/* Search */}
                  <div className="flex items-center space-x-2 w-full lg:w-80 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs">
                    <Search className="w-3.5 h-3.5 text-slate-400" />
                    <input
                      type="text"
                      placeholder="Search title, organization, or source..."
                      value={dataSearch}
                      onChange={(e) => setDataSearch(e.target.value)}
                      className="bg-transparent text-slate-800 focus:outline-none w-full"
                    />
                  </div>

                  {/* Right Controls */}
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <select
                      value={dataScopeFilter}
                      onChange={(e) => setDataScopeFilter(e.target.value as 'all' | 'local' | 'international')}
                      className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5 font-semibold text-slate-700"
                    >
                      <option value="all">All Locations</option>
                      <option value="local">Local (Cambodia)</option>
                      <option value="international">International</option>
                    </select>

                    <select
                      value={dataStatusFilter}
                      onChange={(e) => setDataStatusFilter(e.target.value as 'all' | 'verified' | 'pending')}
                      className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5 font-semibold text-slate-700"
                    >
                      <option value="all">All Statuses</option>
                      <option value="verified">Verified Only</option>
                      <option value="pending">Unverified</option>
                    </select>

                    <button
                      type="button"
                      onClick={() => {
                        setEditingOpp(null);
                        setShowAddDataModal(true);
                      }}
                      className="px-3.5 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-bold flex items-center space-x-1.5 shadow-xs"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add Opportunity Data</span>
                    </button>
                  </div>
                </div>

                {/* Category Filter Pills (Internship, Scholarship, Job Career, etc.) */}
                <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100">
                  <span className="text-[11px] font-bold text-slate-500 mr-1">Filter Category:</span>
                  {CATEGORY_OPTIONS.map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setDataCategoryFilter(cat.id)}
                      className={`px-3 py-1 rounded-xl text-xs font-bold transition-colors ${
                        dataCategoryFilter === cat.id
                          ? 'bg-slate-900 text-white'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                      }`}
                    >
                      {cat.label}
                    </button>
                  ))}
                  <span className="w-full sm:w-auto sm:ml-auto text-[11px] font-semibold text-slate-400">
                    {filteredOpportunities.length} listings shown
                  </span>
                </div>
              </div>

              {/* Data List */}
              <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden divide-y divide-slate-100 text-xs">
                {filteredOpportunities.map((opp) => (
                  <div
                    key={opp.id}
                    className="p-4 flex flex-col md:flex-row md:items-center md:justify-between gap-3 hover:bg-slate-50/70 transition-colors"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 uppercase">
                          {opp.category.replace('_', ' ')}
                        </span>
                        {opp.is_verified ? (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 inline-flex items-center space-x-1">
                            <ShieldCheck className="w-3 h-3" />
                            <span>Verified</span>
                          </span>
                        ) : (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-amber-50 text-amber-700">
                            Unverified
                          </span>
                        )}
                        <span className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-slate-100 text-slate-600">
                          {opp.location_type === 'local' ? 'Cambodia' : opp.country}
                        </span>
                      </div>

                      <h4 className="font-bold text-slate-900 text-sm truncate">{opp.title}</h4>
                      <p className="text-slate-500">
                        {opp.organization} • {opp.province_city || opp.country} • Source:{' '}
                        <span className="font-semibold text-slate-700">{opp.source_name}</span>
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingOpp(opp);
                          setShowAddDataModal(true);
                        }}
                        className="px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold flex items-center space-x-1"
                      >
                        <Pencil className="w-3 h-3" />
                        <span>Edit</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleToggleVerify(opp.id)}
                        className={`px-3 py-1.5 rounded-xl font-semibold flex items-center space-x-1 transition-colors ${
                          opp.is_verified
                            ? 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                            : 'bg-emerald-600 text-white hover:bg-emerald-700'
                        }`}
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>{opp.is_verified ? 'Unverify' : 'Verify'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleDeleteOpportunity(opp.id)}
                        className="p-1.5 rounded-xl text-rose-500 hover:bg-rose-50 border border-transparent hover:border-rose-200 transition-colors"
                        title="Delete Listing"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}

                {filteredOpportunities.length === 0 && (
                  <div className="p-10 text-center text-slate-400">
                    No centralized opportunities match the selected filters.
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 3: CENTRALIZED SOURCES & MANUAL RETRIEVAL */}
          {activeTab === 'sources' && (
            <div className="space-y-4">
              {scheduleStatus && !scheduleStatus.enabled && (
                <div role="status" className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
                  <strong>Automatic retrieval is off on this server.</strong> Sources set to a schedule only run when you
                  click Retrieve. Set <code>CRAWLER_SCHEDULE_ENABLED=true</code> (and leave <code>CRAWLER_OFFLINE</code> unset)
                  on one backend to turn it on.
                </div>
              )}
              {/* Manual Retrieval Callout Banner */}
              <div className="p-4 sm:p-5 rounded-2xl bg-indigo-600 text-white flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 shadow-md">
                <div className="space-y-1">
                  <div className="inline-flex items-center space-x-1.5 text-[11px] font-bold uppercase tracking-wider text-blue-100">
                    <Radar className="w-3.5 h-3.5" />
                    <span>Manual Source Retrieval & Centralization</span>
                  </div>
                  <h3 className="text-sm sm:text-base font-extrabold">
                    Retrieve Opportunities from Social Media & External Platforms
                  </h3>
                  <p className="text-xs text-blue-100">
                    Paste a Facebook post, Telegram channel announcement, LinkedIn job, or portal URL to extract and centralize into OpportunityHub.
                  </p>
                </div>
                <div className="flex items-center space-x-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setShowManualRetrieveModal(true)}
                    className="px-4 py-2 bg-white text-indigo-700 hover:bg-blue-50 rounded-xl text-xs font-extrabold shadow-sm flex items-center space-x-1.5"
                  >
                    <Radar className="w-3.5 h-3.5" />
                    <span>Retrieve Source Manually</span>
                  </button>
                </div>
              </div>

              {/* Filter Toolbar */}
              <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs p-4 space-y-3">
                <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
                  <div className="flex items-center space-x-2 w-full lg:w-80 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs">
                    <Search className="w-3.5 h-3.5 text-slate-400" />
                    <input
                      type="text"
                      placeholder="Search source name, platform (Facebook, CamHR...), or URL..."
                      value={searchSource}
                      onChange={(e) => setSearchSource(e.target.value)}
                      className="bg-transparent text-slate-800 focus:outline-none w-full"
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <select
                      value={sourceTypeFilter}
                      onChange={(e) => setSourceTypeFilter(e.target.value)}
                      className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5 font-semibold text-slate-700"
                    >
                      {SOURCE_TYPE_OPTIONS.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.label}
                        </option>
                      ))}
                    </select>

                    <button
                      type="button"
                      onClick={() => setShowAddSourceModal(true)}
                      className="px-3.5 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-bold flex items-center space-x-1.5"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Register Source</span>
                    </button>
                  </div>
                </div>

                {/* Category Pills */}
                <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100">
                  <span className="text-[11px] font-bold text-slate-500 mr-1">Filter Category:</span>
                  {CATEGORY_OPTIONS.map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setSourceCategoryFilter(cat.id)}
                      className={`px-3 py-1 rounded-xl text-xs font-bold transition-colors ${
                        sourceCategoryFilter === cat.id
                          ? 'bg-slate-900 text-white'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                      }`}
                    >
                      {cat.label}
                    </button>
                  ))}
                  <span className="w-full sm:w-auto sm:ml-auto text-[11px] font-semibold text-slate-400">
                    {filteredSources.length} sources
                  </span>
                </div>
              </div>

              {/* Sources Table */}
              <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[860px] text-left text-xs text-slate-700">
                    <thead className="bg-slate-50 text-slate-500 font-bold border-b border-slate-100">
                      <tr>
                        <th className="py-3 px-4">Source & Platform</th>
                        <th className="py-3 px-4">Type</th>
                        <th className="py-3 px-4">Category</th>
                        <th className="py-3 px-4">Scope</th>
                        <th className="py-3 px-4">Schedule</th>
                        <th className="py-3 px-4">Status / Total</th>
                        <th className="py-3 px-4 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 font-medium">
                      {filteredSources.map((source) => {
                        const badge = getSourceTypeBadge(source.source_type);
                        const TypeIcon = badge.icon;
                        return (
                          <tr key={source.id} className="hover:bg-slate-50/70 transition-colors">
                            <td className="py-3.5 px-4 max-w-xs">
                              <span className="font-bold text-slate-900 block">{source.name}</span>
                              <a
                                href={source.target_url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-[11px] text-blue-600 hover:underline inline-flex items-center space-x-1 truncate max-w-[260px]"
                              >
                                <span className="truncate">{source.target_url}</span>
                                <ExternalLink className="w-2.5 h-2.5 shrink-0" />
                              </a>
                              {source.description && (
                                <p className="text-[11px] text-slate-400 line-clamp-1 mt-0.5">
                                  {source.description}
                                </p>
                              )}
                            </td>
                            <td className="py-3.5 px-4">
                              <span
                                className={`px-2 py-0.5 rounded-lg text-[10px] font-bold border inline-flex items-center space-x-1 ${badge.cls}`}
                              >
                                <TypeIcon className="w-3 h-3" />
                                <span>{source.platform_name || badge.label}</span>
                              </span>
                            </td>
                            <td className="py-3.5 px-4 capitalize font-semibold">
                              {source.category.replace('_', ' ')}
                            </td>
                            <td className="py-3.5 px-4">
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-bold inline-flex items-center space-x-1 ${
                                  source.location_type === 'local'
                                    ? 'bg-blue-50 text-blue-700'
                                    : 'bg-indigo-50 text-indigo-700'
                                }`}
                              >
                                {source.location_type === 'local' ? (
                                  <MapPin className="w-2.5 h-2.5" />
                                ) : (
                                  <Globe className="w-2.5 h-2.5" />
                                )}
                                <span>{source.location_type === 'local' ? 'Local' : 'Overseas'}</span>
                              </span>
                            </td>
                            <td className="py-3.5 px-4">
                              <SourceScheduleControl
                                source={source}
                                schedulerOn={scheduleStatus?.enabled ?? true}
                                onChange={(change) => handleScheduleChange(source, change)}
                              />
                            </td>
                            <td className="py-3.5 px-4">
                              <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                                <span
                                  className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase ${
                                    source.status === 'active'
                                      ? 'bg-emerald-50 text-emerald-700'
                                      : 'bg-amber-50 text-amber-700'
                                  }`}
                                >
                                  {source.status}
                                </span>
                                <span className="font-bold text-slate-900">
                                  {source.items_scraped_total} items
                                </span>
                              </div>
                            </td>
                            <td className="py-3.5 px-4 text-right">
                              <div className="inline-flex items-center space-x-1.5">
                                <button
                                  type="button"
                                  onClick={() => handleTriggerScraper(source.id)}
                                  disabled={runningId === source.id}
                                  className="px-2.5 py-1.5 text-xs font-bold rounded-lg bg-blue-50 text-blue-700 hover:bg-blue-100 border border-blue-200 transition-colors disabled:opacity-50 inline-flex items-center space-x-1"
                                >
                                  {runningId === source.id ? (
                                    <RefreshCw className="w-3 h-3 animate-spin" />
                                  ) : (
                                    <Play className="w-3 h-3" />
                                  )}
                                  <span>{runningId === source.id ? 'Retrieving...' : 'Retrieve'}</span>
                                </button>

                                <button
                                  type="button"
                                  onClick={() => handleToggleSourceStatus(source)}
                                  className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100"
                                  title={source.status === 'active' ? 'Pause source' : 'Activate source'}
                                >
                                  {source.status === 'active' ? (
                                    <PauseCircle className="w-4 h-4" />
                                  ) : (
                                    <PlayCircle className="w-4 h-4 text-emerald-600" />
                                  )}
                                </button>

                                <button
                                  type="button"
                                  onClick={() => handleDeleteSource(source)}
                                  className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50"
                                  title="Delete source"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}

                      {filteredSources.length === 0 && (
                        <tr>
                          <td colSpan={7} className="p-8 text-center text-slate-400">
                            No sources match the selected category or platform filter.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: USERS & RBAC ROLES */}
          {activeTab === 'users' && (
            <div className="space-y-4">
              {/* Role Breakdown Cards */}
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                {[
                  { key: 'all' as const, label: 'All Users', count: userCounts.all, cls: 'text-slate-900' },
                  { key: 'student' as const, label: 'Students', count: userCounts.student, cls: 'text-blue-600' },
                  { key: 'staff' as const, label: 'Career Staff', count: userCounts.staff, cls: 'text-emerald-600' },
                  { key: 'teacher' as const, label: 'Teachers', count: userCounts.teacher, cls: 'text-purple-600' },
                  { key: 'admin' as const, label: 'Admins', count: userCounts.admin, cls: 'text-rose-600' },
                ].map((stat) => (
                  <button
                    key={stat.key}
                    type="button"
                    onClick={() => setRoleFilter(stat.key)}
                    className={`p-3.5 rounded-2xl bg-white border text-left transition-all ${
                      roleFilter === stat.key
                        ? 'border-blue-500 ring-2 ring-blue-500/10 shadow-xs'
                        : 'border-slate-200/80 hover:border-slate-300'
                    }`}
                  >
                    <span className="text-[11px] font-semibold text-slate-500 block">{stat.label}</span>
                    <span className={`text-xl font-black mt-0.5 block ${stat.cls}`}>{stat.count}</span>
                  </button>
                ))}
              </div>

              <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden">
                <div className="p-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <div className="flex items-center space-x-2 w-full sm:w-80 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs">
                    <Search className="w-3.5 h-3.5 text-slate-400" />
                    <input
                      type="text"
                      placeholder="Search student, staff, teacher by name or email..."
                      value={searchUser}
                      onChange={(e) => setSearchUser(e.target.value)}
                      className="bg-transparent text-slate-800 focus:outline-none w-full"
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                    <select
                      value={roleFilter}
                      onChange={(e) => setRoleFilter(e.target.value as 'all' | UserRole)}
                      className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5 text-xs text-slate-700 font-semibold focus:outline-none capitalize"
                    >
                      <option value="all">All Roles ({userCounts.all})</option>
                      <option value="student">Student ({userCounts.student})</option>
                      <option value="staff">Staff ({userCounts.staff})</option>
                      <option value="teacher">Teacher ({userCounts.teacher})</option>
                      <option value="admin">Admin ({userCounts.admin})</option>
                      <option value="public">Public ({userCounts.public})</option>
                    </select>

                    <button
                      type="button"
                      onClick={() => setShowAddUserModal(true)}
                      className="px-3.5 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold flex items-center space-x-1.5"
                    >
                      <UserPlus className="w-3.5 h-3.5" />
                      <span>Add User</span>
                    </button>
                  </div>
                </div>

                {/* Users Table */}
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[680px] text-left text-xs">
                    <thead className="bg-slate-50 text-slate-500 uppercase tracking-wider font-bold border-b border-slate-100">
                      <tr>
                        <th className="p-4">User</th>
                        <th className="p-4">Department / Field</th>
                        <th className="p-4">Role</th>
                        <th className="p-4">Joined</th>
                        <th className="p-4 text-right">Manage</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 font-medium text-slate-700">
                      {filteredUsers.map((user) => (
                        <tr key={user.id} className="hover:bg-slate-50/60 transition-colors">
                          <td className="p-4">
                            <div className="flex items-center space-x-3">
                              <div className="w-8 h-8 rounded-full bg-blue-600 text-white flex items-center justify-center font-bold text-xs shrink-0">
                                {user.full_name.charAt(0).toUpperCase()}
                              </div>
                              <div>
                                <span className="font-bold text-slate-900 block">{user.full_name}</span>
                                <span className="text-slate-400 text-[11px] block">{user.email}</span>
                              </div>
                            </div>
                          </td>
                          <td className="p-4">
                            <span className="text-slate-800 font-semibold block">
                              {user.field_of_study || 'General'}
                            </span>
                            <span className="text-slate-400 text-[11px] block">
                              {user.education_level || 'Member'}
                            </span>
                          </td>
                          <td className="p-4">
                            <span
                              className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider inline-flex items-center ${
                                user.role === 'admin'
                                  ? 'bg-rose-100 text-rose-800 border border-rose-200'
                                  : user.role === 'staff'
                                  ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                                  : user.role === 'teacher'
                                  ? 'bg-purple-100 text-purple-800 border border-purple-200'
                                  : 'bg-blue-100 text-blue-800 border border-blue-200'
                              }`}
                            >
                              {user.role}
                            </span>
                            {user.requested_role && (
                              <button
                                type="button"
                                onClick={() => setActiveTab('requests')}
                                className="block mt-1 text-[11px] font-semibold text-purple-700 hover:underline"
                              >
                                Wants {user.requested_role} →
                              </button>
                            )}
                          </td>
                          <td className="p-4 text-slate-500">
                            {user.created_at ? new Date(user.created_at).toLocaleDateString() : '—'}
                          </td>
                          <td className="p-4 text-right">
                            <div className="inline-flex items-center space-x-2">
                              <select
                                value={user.role}
                                onChange={(e) => handleRoleChange(user.id, e.target.value as UserRole)}
                                className="bg-white border border-slate-200 hover:border-blue-500 rounded-xl px-2.5 py-1.5 text-xs text-slate-800 font-bold focus:outline-none cursor-pointer capitalize"
                              >
                                <option value="student">Student</option>
                                {/* The backend refuses to promote someone whose email is not verified yet. */}
                                <option value="teacher" disabled={user.email_verified === false}>Teacher</option>
                                <option value="staff" disabled={user.email_verified === false}>Staff</option>
                                <option value="admin" disabled={user.email_verified === false}>Admin</option>
                                <option value="public">Public</option>
                              </select>
                              {user.email_verified === false && (
                                <span
                                  className="text-amber-700 text-[11px] font-semibold"
                                  title="Promote after they verify their email"
                                >
                                  Email not verified
                                </span>
                              )}
                              {currentUser.id !== user.id && (
                                <button
                                  type="button"
                                  onClick={() => handleDeleteUser(user)}
                                  className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50"
                                  title="Delete user"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                      {filteredUsers.length === 0 && (
                        <tr>
                          <td colSpan={5} className="p-8 text-center text-slate-400">
                            No users matched your search criteria.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* TAB 5: ANALYTICS */}
          {activeTab === 'analytics' && (
            <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden p-2 sm:p-4">
              <StaffAnalyticsView />
            </div>
          )}

          {/* TAB 6: AUDIT LOGS */}
          {activeTab === 'logs' && (
            <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
                <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                  Centralized Source Retrieval & Deduplication Logs
                </h3>
                <span className="text-xs text-slate-400">{logs.length} recent events</span>
              </div>

              <div className="space-y-2.5">
                {logs.map((log) => (
                  <div
                    key={log.id}
                    className="flex flex-col sm:flex-row sm:items-center sm:justify-between p-3.5 rounded-xl bg-slate-50 border border-slate-100 text-xs"
                  >
                    <div className="flex items-center space-x-2.5">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      <div>
                        <span className="font-bold text-slate-900">{log.source_name}</span>
                        <span
                          className={`ml-2 px-1.5 py-0.5 rounded-md text-[10px] font-bold ${
                            log.triggered_by === 'scheduled' ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {log.triggered_by === 'scheduled' ? 'Scheduled' : 'Manual'}
                        </span>
                        <span className="text-slate-400 block text-[11px]">
                          {new Date(log.started_at).toLocaleString()}
                        </span>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-slate-600 mt-2 sm:mt-0 font-medium">
                      <span>
                        Found: <strong className="text-slate-800">{log.items_found}</strong>
                      </span>
                      <span>
                        New Centralized: <strong className="text-emerald-700">{log.new_items}</strong>
                      </span>
                      <span>
                        Duplicates Skipped: <strong className="text-amber-700">{log.duplicates}</strong>
                      </span>
                    </div>
                  </div>
                ))}

                {logs.length === 0 && (
                  <div className="py-8 text-center text-xs text-slate-400">
                    No retrieval logs recorded yet.
                  </div>
                )}
              </div>
            </div>
          )}
        </main>
      </div>

      {/* Modals */}
      <AddSourceModal
        isOpen={showAddSourceModal}
        onClose={() => setShowAddSourceModal(false)}
        onAddSource={handleAddSource}
      />

      <AdminAddOpportunityModal
        isOpen={showAddDataModal}
        onClose={() => {
          setShowAddDataModal(false);
          setEditingOpp(null);
        }}
        editingOpportunity={editingOpp}
        onSaved={handleOpportunitySaved}
      />

      <ManualRetrieveModal
        isOpen={showManualRetrieveModal}
        onClose={() => setShowManualRetrieveModal(false)}
        onPublished={(newOpp) => {
          setOpportunities((prev) => [newOpp, ...prev]);
          loadData();
        }}
      />

      <AdminAddUserModal
        isOpen={showAddUserModal}
        onClose={() => setShowAddUserModal(false)}
        onCreated={(u) => setUsersList((prev) => [...prev, u])}
      />
    </div>
  );
}

export default function AdminPage() {
  return (
    <RoleGuard allow={['admin']}>
      <AdminPortal />
    </RoleGuard>
  );
}
