'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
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
  SlidersHorizontal,
  Users,
  AlertTriangle,
  XCircle,
  Pause,
} from 'lucide-react';
import { toast } from 'sonner';
import { ScraperSource, ScraperSourceInput, ScraperLog, Opportunity, NotificationItem, User, UserRole } from '@/types';
import { timeAgo } from '@/lib/utils';
import {
  fetchScraperSources,
  fetchScraperLogs,
  fetchAllOpportunities,
  fetchNotifications,
  fetchAdminUsers,
  updateUserRole,
  createScraperSource,
  updateScraperSource,
  triggerScraperSource,
  updateOpportunity,
  deleteOpportunity,
} from '@/services/api';
import { AddSourceModal } from '@/components/AddSourceModal';
import { NotificationDropdown } from '@/components/NotificationDropdown';
import { AlertSettingsModal } from '@/components/AlertSettingsModal';
import { StaffAnalyticsView } from '@/components/StaffAnalyticsView';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { RoleGuard } from '@/components/RoleGuard';

type AdminTab = 'overview' | 'crawlers' | 'moderation' | 'users' | 'analytics' | 'logs';

function AdminPortal() {
  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [sources, setSources] = useState<ScraperSource[]>([]);
  const [logs, setLogs] = useState<ScraperLog[]>([]);
  const [opportunities, setOpportunities] = useState<Opportunity[]>([]);
  const [runningId, setRunningId] = useState<number | null>(null);
  const [showAddModal, setShowAddModal] = useState(false);
  const [moderationFilter, setModerationFilter] = useState<'all' | 'verified' | 'pending'>('all');
  const [searchCrawler, setSearchCrawler] = useState('');
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [showNotifications, setShowNotifications] = useState(false);
  const [showAlertSettings, setShowAlertSettings] = useState(false);
  const [usersList, setUsersList] = useState<User[]>([]);
  const [searchUser, setSearchUser] = useState('');
  const [roleFilter, setRoleFilter] = useState<'all' | UserRole>('all');
  const [toDelete, setToDelete] = useState<Opportunity | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadData = async () => {
    try {
      const [srcs, lgs, opps, notifs, usrs] = await Promise.allSettled([
        fetchScraperSources(),
        fetchScraperLogs(),
        fetchAllOpportunities(),
        fetchNotifications(),
        fetchAdminUsers(),
      ]);

      if (srcs.status === 'fulfilled') setSources(srcs.value);
      if (lgs.status === 'fulfilled') setLogs(lgs.value);
      if (opps.status === 'fulfilled') setOpportunities(opps.value.items || []);
      if (notifs.status === 'fulfilled') setNotifications(notifs.value);
      if (usrs.status === 'fulfilled') setUsersList(usrs.value);
    } catch (e) {
      console.error('Failed to load admin data', e);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const [decidingId, setDecidingId] = useState<number | null>(null);

  // Any role update also settles a pending teacher/staff request on the server.
  const saveRole = async (userId: number, newRole: UserRole) => {
    const updated = await updateUserRole(userId, newRole);
    setUsersList(prev => prev.map(u => (u.id === userId ? updated : u)));
    return updated;
  };

  const handleRoleChange = async (userId: number, newRole: UserRole) => {
    try {
      await saveRole(userId, newRole);
      toast.success('User role updated successfully', {
        description: `User role changed to ${newRole.toUpperCase()}`,
      });
    } catch (err) {
      toast.error('Failed to update user role', {
        description: err instanceof Error ? err.message : undefined,
      });
    }
  };

  const handleDecideRequest = async (user: User, approve: boolean) => {
    if (!user.requested_role) return;
    setDecidingId(user.id);
    try {
      // Approve = grant the requested role. Decline = keep the current role (clears the request).
      await saveRole(user.id, approve ? user.requested_role : user.role);
      toast.success(approve ? `${user.full_name} is now ${user.requested_role}` : 'Request declined', {
        description: approve
          ? 'The new access applies the next time they open the app.'
          : `${user.full_name} keeps ${user.role} access.`,
      });
    } catch (err) {
      toast.error("Couldn't save that decision", {
        description: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setDecidingId(null);
    }
  };

  const pendingUsers = usersList.filter(u => u.requested_role);

  const filteredUsers = usersList.filter(u => {
    const matchesRole = roleFilter === 'all' || u.role === roleFilter;
    const matchesSearch =
      u.full_name.toLowerCase().includes(searchUser.toLowerCase()) ||
      u.email.toLowerCase().includes(searchUser.toLowerCase());
    return matchesRole && matchesSearch;
  });

  const unreadCount = notifications.filter(n => !n.read).length;

  const handleMarkAllNotificationsRead = () => {
    setNotifications(prev => prev.map(n => ({ ...n, read: true })));
  };

  // Trigger individual scraper via backend
  const handleTriggerScraper = async (id: number) => {
    setRunningId(id);
    try {
      const newLog = await triggerScraperSource(id);
      setLogs(prev => [newLog, ...prev]);
      // Reload from the server: totals, success rate, status and the new listings.
      fetchScraperSources().then(setSources).catch(() => {});
      fetchAllOpportunities().then(res => setOpportunities(res.items)).catch(() => {});
      announceRun(newLog);
    } catch {
      toast.error("Couldn't reach the server to start the crawl");
    } finally {
      setRunningId(null);
    }
  };

  // Run all scrapers
  const handleRunAllScrapers = async () => {
    setRunningId(-1);
    try {
      const runs: ScraperLog[] = [];
      for (const s of sources.filter(src => src.status !== 'paused')) {
        const result = await triggerScraperSource(s.id).catch(() => null);
        if (result) runs.push(result);
      }
      const [newSrcs, newLogs, opps] = await Promise.all([fetchScraperSources(), fetchScraperLogs(), fetchAllOpportunities()]);
      setSources(newSrcs);
      setLogs(newLogs);
      setOpportunities(opps.items);
      const failed = runs.filter(r => r.status === 'ERROR').length;
      const added = runs.reduce((n, r) => n + r.new_items, 0);
      (failed ? toast.warning : toast.success)(`Ran ${runs.length} source${runs.length === 1 ? '' : 's'}`, {
        description: `${added} new listing${added === 1 ? '' : 's'}${failed ? `, ${failed} failed (see Logs)` : ''}.`,
      });
    } catch {
      toast.error('Failed to execute all crawlers');
    } finally {
      setRunningId(null);
    }
  };

  // Throws on failure so the modal stays open and shows the server's reason.
  const handleAddSource = async (input: ScraperSourceInput) => {
    const created = await createScraperSource(input);
    setSources(prev => [...prev, created]);
    toast.success('Crawler source added', { description: 'Use "Run" to crawl it now.' });
  };

  const handleTogglePause = async (source: ScraperSource) => {
    const next = source.status === 'paused' ? 'active' : 'paused';
    try {
      const updated = await updateScraperSource(source.id, { status: next });
      setSources(prev => prev.map(s => (s.id === source.id ? { ...s, ...updated } : s)));
      toast.success(next === 'paused' ? `${source.name} paused` : `${source.name} resumed`);
    } catch (err) {
      toast.error("Couldn't change the source", { description: err instanceof Error ? err.message : undefined });
    }
  };

  const handleToggleVerify = async (id: number) => {
    const opp = opportunities.find(o => o.id === id);
    if (!opp) return;
    const newStatus = !opp.is_verified;
    setOpportunities(prev =>
      prev.map(o => (o.id === id ? { ...o, is_verified: newStatus } : o))
    );
    try {
      await updateOpportunity(id, { is_verified: newStatus });
      toast.success(newStatus ? 'Listing verified & published' : 'Listing unverified');
    } catch {
      toast.error('Failed to update verification status on server');
    }
  };

  const confirmDeleteOpportunity = async () => {
    if (!toDelete) return;
    setDeleting(true);
    try {
      await deleteOpportunity(toDelete.id);
      setOpportunities(prev => prev.filter(opp => opp.id !== toDelete.id));
      toast.success('Opportunity removed from database');
      setToDelete(null);
    } catch (err) {
      toast.error('Failed to delete opportunity', {
        description: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setDeleting(false);
    }
  };

  const totalScraped = sources.reduce((acc, s) => acc + s.items_scraped_total, 0);
  const activeSourcesCount = sources.filter(s => s.status === 'active').length;
  const totalItemsFound = logs.reduce((acc, l) => acc + (l.items_found || 0), 0);
  const totalNewItems = logs.reduce((acc, l) => acc + (l.new_items || 0), 0);
  const dedupEfficiency = totalItemsFound > 0 ? (((totalItemsFound - totalNewItems) / totalItemsFound) * 100).toFixed(1) + '%' : '0.0%';

  const filteredSources = sources.filter(s =>
    s.name.toLowerCase().includes(searchCrawler.toLowerCase()) ||
    s.target_url.toLowerCase().includes(searchCrawler.toLowerCase())
  );

  const filteredOpportunities = opportunities.filter(opp => {
    if (moderationFilter === 'verified') return opp.is_verified;
    if (moderationFilter === 'pending') return !opp.is_verified;
    return true;
  });

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col md:flex-row text-slate-900 font-sans">
      {/* Left Sidebar */}
      <aside className="w-full md:w-64 bg-slate-900 text-slate-300 flex flex-col justify-between shrink-0 border-r border-slate-800">
        <div>
          {/* Admin Header */}
          <div className="p-5 border-b border-slate-800 flex items-center space-x-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-blue-600 to-indigo-600 flex items-center justify-center text-white shadow-md">
              <Database className="w-4 h-4" />
            </div>
            <div>
              <h1 className="font-bold text-sm text-white tracking-tight">OppHub Admin</h1>
              <p className="text-[11px] text-slate-400">Management & Crawlers</p>
            </div>
          </div>

          {/* Navigation Links */}
          <nav className="p-3 space-y-1 text-xs font-semibold">
            <button
              onClick={() => setActiveTab('overview')}
              className={`w-full flex items-center space-x-2.5 px-3 py-2.5 rounded-xl transition-all ${
                activeTab === 'overview'
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-slate-400 hover:text-white hover:bg-slate-800'
              }`}
            >
              <LayoutDashboard className="w-4 h-4" />
              <span>Overview & KPIs</span>
            </button>

            <button
              onClick={() => setActiveTab('crawlers')}
              className={`w-full flex items-center space-x-2.5 px-3 py-2.5 rounded-xl transition-all ${
                activeTab === 'crawlers'
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-slate-400 hover:text-white hover:bg-slate-800'
              }`}
            >
              <Server className="w-4 h-4" />
              <span>Web Crawlers & Spiders</span>
            </button>

            <button
              onClick={() => setActiveTab('moderation')}
              className={`w-full flex items-center space-x-2.5 px-3 py-2.5 rounded-xl transition-all ${
                activeTab === 'moderation'
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-slate-400 hover:text-white hover:bg-slate-800'
              }`}
            >
              <ShieldCheck className="w-4 h-4" />
              <span>Content Moderation</span>
            </button>

            <button
              onClick={() => setActiveTab('users')}
              className={`w-full flex items-center space-x-2.5 px-3 py-2.5 rounded-xl transition-all ${
                activeTab === 'users'
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-slate-400 hover:text-white hover:bg-slate-800'
              }`}
            >
              <Users className="w-4 h-4" />
              <span>User Roles & RBAC</span>
              {pendingUsers.length > 0 && (
                <span
                  className="ml-auto min-w-[20px] h-5 px-1.5 rounded-full bg-amber-400 text-slate-900 text-[10px] font-black flex items-center justify-center"
                  title={`${pendingUsers.length} role request(s) waiting`}
                >
                  {pendingUsers.length}
                </span>
              )}
            </button>

            <button
              onClick={() => setActiveTab('analytics')}
              className={`w-full flex items-center space-x-2.5 px-3 py-2.5 rounded-xl transition-all ${
                activeTab === 'analytics'
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-slate-400 hover:text-white hover:bg-slate-800'
              }`}
            >
              <BarChart3 className="w-4 h-4" />
              <span>Student & Search Analytics</span>
            </button>

            <button
              onClick={() => setActiveTab('logs')}
              className={`w-full flex items-center space-x-2.5 px-3 py-2.5 rounded-xl transition-all ${
                activeTab === 'logs'
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-slate-400 hover:text-white hover:bg-slate-800'
              }`}
            >
              <FileText className="w-4 h-4" />
              <span>Ingestion Audit Logs</span>
            </button>
          </nav>
        </div>

        {/* Back to Client Experience */}
        <div className="p-4 border-t border-slate-800">
          <Link
            href="/"
            className="flex items-center space-x-2 text-xs font-semibold text-slate-400 hover:text-white bg-slate-800/80 hover:bg-slate-800 px-3 py-2.5 rounded-xl transition-colors border border-slate-700/60"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Return to Client Portal</span>
          </Link>
        </div>
      </aside>

      {/* Main Admin Content */}
      <main className="flex-1 flex flex-col min-w-0 overflow-y-auto">
        {/* Top Header Bar */}
        <header className="bg-white border-b border-slate-200/80 px-6 py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 sticky top-0 z-10">
          <div>
            <div className="flex items-center space-x-2 text-xs text-slate-400 font-medium">
              <span>Admin Console</span>
              <span>/</span>
              <span className="capitalize text-slate-700 font-semibold">{activeTab}</span>
            </div>
            <h2 className="text-lg font-bold text-slate-900 capitalize mt-0.5">
              {activeTab === 'overview' && 'System Health & Crawl Metrics'}
              {activeTab === 'crawlers' && 'Scraper Sources & Automated Pipeline'}
              {activeTab === 'moderation' && 'Listing Moderation & Verification'}
              {activeTab === 'analytics' && 'Engagement & Keyword Intelligence'}
              {activeTab === 'logs' && 'Crawler Ingestion History & Deduplication'}
            </h2>
          </div>

          <div className="flex items-center space-x-2.5">
            <div className="flex items-center space-x-1.5 px-3 py-1.5 bg-emerald-50 text-emerald-700 border border-emerald-200/80 rounded-xl text-xs font-semibold shadow-2xs">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              <span>{activeSourcesCount} Spiders Active</span>
            </div>

            {/* Ingestion & Alert Rules Settings Button */}
            <button
              onClick={() => setShowAlertSettings(true)}
              className="px-3 py-1.5 bg-white hover:bg-slate-50 text-slate-700 hover:text-slate-900 border border-slate-200/80 rounded-xl text-xs font-semibold flex items-center space-x-1.5 shadow-2xs transition-all cursor-pointer"
              title="Update Alert & Ingestion Rules"
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-slate-600" />
              <span className="hidden md:inline text-xs">Update Rules</span>
            </button>

            {/* Notification Bell with Dropdown */}
            <div className="relative">
              <button
                onClick={() => setShowNotifications(!showNotifications)}
                className="px-3 py-1.5 bg-white hover:bg-slate-50 text-slate-700 hover:text-slate-900 border border-slate-200/80 rounded-xl text-xs font-semibold flex items-center space-x-1.5 shadow-2xs transition-all relative cursor-pointer"
                title="System Pipeline & Ingestion Alerts"
              >
                <Bell className="w-3.5 h-3.5 text-slate-600" />
                <span className="hidden md:inline text-xs">Alerts</span>
                {unreadCount > 0 && (
                  <span className="w-2 h-2 bg-blue-600 rounded-full animate-pulse ml-0.5" />
                )}
              </button>

              <NotificationDropdown
                notifications={notifications}
                isOpen={showNotifications}
                onClose={() => setShowNotifications(false)}
                onMarkAllAsRead={handleMarkAllNotificationsRead}
                onSelectNotification={() => {
                  setShowNotifications(false);
                  setActiveTab('logs');
                }}
              />
            </div>

            {activeTab === 'crawlers' && (
              <button
                onClick={() => setShowAddModal(true)}
                className="px-3.5 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-semibold flex items-center space-x-1.5 shadow-sm transition-all"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Source URL</span>
              </button>
            )}

            <button
              onClick={handleRunAllScrapers}
              disabled={runningId === -1}
              className="px-3.5 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-semibold flex items-center space-x-1.5 transition-all disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${runningId === -1 ? 'animate-spin' : ''}`} />
              <span>{runningId === -1 ? 'Running Pipeline...' : 'Run All Spiders'}</span>
            </button>
          </div>
        </header>

        {/* Tab Views */}
        <div className="p-6 space-y-6">
          {/* TAB 1: OVERVIEW */}
          {activeTab === 'overview' && (
            <div className="space-y-6">
              {/* Stat Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-sm">
                  <span className="text-xs font-medium text-slate-500 block">Active Target Sources</span>
                  <span className="text-2xl font-black text-slate-900 mt-1 block">{activeSourcesCount}</span>
                  <span className="text-[11px] text-slate-500 font-semibold mt-1 block">
                    of {sources.length} configured
                  </span>
                </div>

                <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-sm">
                  <span className="text-xs font-medium text-slate-500 block">Total Opportunities Ingested</span>
                  <span className="text-2xl font-black text-blue-600 mt-1 block">{totalScraped}</span>
                  <span className="text-[11px] text-slate-400 font-medium mt-1 block">Across Cambodia & Abroad</span>
                </div>

                <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-sm">
                  <span className="text-xs font-medium text-slate-500 block">Deduplication Efficiency</span>
                  <span className="text-2xl font-black text-indigo-600 mt-1 block">{dedupEfficiency}</span>
                  <span className="text-[11px] text-slate-400 font-medium mt-1 block" title="The Run button records a simulated run until the real crawler is built.">
                    Duplicates skipped across crawler runs
                  </span>
                </div>

                <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-sm">
                  <span className="text-xs font-medium text-slate-500 block">Verified Institutional Posts</span>
                  <span className="text-2xl font-black text-emerald-600 mt-1 block">
                    {opportunities.filter(o => o.is_verified).length}
                  </span>
                  <span className="text-[11px] text-slate-400 font-medium mt-1 block">Authenticated partners</span>
                </div>
              </div>

              {/* Spider Health Quick Matrix */}
              <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-5 space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                  <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                    Crawler Pipeline Operational Status
                  </h3>
                  <span className="text-xs text-slate-400">Strict robots.txt Rate-Limiting Enforced</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
                  {sources.length > 0 ? (
                    sources.map((src) => (
                      <div key={src.id} className="p-4 rounded-xl bg-slate-50 border border-slate-100 space-y-1.5">
                        <div className="flex items-center justify-between">
                          <span className="text-slate-400 block font-medium capitalize">{src.category} Spider</span>
                          <span className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                            src.status === 'active' ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-700'
                          }`}>
                            {src.status}
                          </span>
                        </div>
                        <span className="font-bold text-slate-800 text-sm block truncate">{src.name}</span>
                        <span className="text-blue-700 font-semibold block">
                          Schedule: {src.schedule_interval} • {src.items_scraped_total} ingested
                        </span>
                      </div>
                    ))
                  ) : (
                    <div className="col-span-full py-4 text-center text-slate-400 text-xs">
                      No crawlers configured yet.
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: CRAWLERS */}
          {activeTab === 'crawlers' && (
            <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden space-y-4">
              <div className="p-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div className="flex items-center space-x-2 w-full sm:w-72 bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5 text-xs">
                  <Search className="w-3.5 h-3.5 text-slate-400" />
                  <input
                    type="text"
                    placeholder="Search scraper source or URL..."
                    value={searchCrawler}
                    onChange={(e) => setSearchCrawler(e.target.value)}
                    className="bg-transparent text-slate-800 focus:outline-none w-full"
                  />
                </div>

                <div className="text-xs text-slate-400 font-medium">
                  Showing {filteredSources.length} configured endpoints
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs text-slate-700">
                  <thead className="bg-slate-50 text-slate-500 font-semibold border-b border-slate-100">
                    <tr>
                      <th className="py-3 px-5">Source & Target URL</th>
                      <th className="py-3 px-4">Category</th>
                      <th className="py-3 px-4">Scope</th>
                      <th className="py-3 px-4">Schedule</th>
                      <th className="py-3 px-4">Last Run</th>
                      <th className="py-3 px-4">Total Ingested</th>
                      <th className="py-3 px-4">Success Rate</th>
                      <th className="py-3 px-5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-medium">
                    {filteredSources.map(source => (
                      <tr key={source.id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="py-3.5 px-5">
                          <span className="font-bold text-slate-900 flex items-center gap-1.5">
                            {source.name}
                            <SourceStatus status={source.status} />
                          </span>
                          <a
                            href={source.target_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-[11px] text-blue-600 hover:underline truncate max-w-xs block flex items-center space-x-1"
                          >
                            <span>{source.target_url}</span>
                            <ExternalLink className="w-2.5 h-2.5" />
                          </a>
                          <span className="text-[10px] text-slate-400">
                            {source.parser === 'rss' ? 'RSS / Atom feed' : source.parser === 'jsonld' ? 'JobPosting pages' : 'Auto-detect'}
                            {' · up to '}{source.max_items} per run
                          </span>
                        </td>
                        <td className="py-3.5 px-4 capitalize font-semibold">{source.category}</td>
                        <td className="py-3.5 px-4">
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold inline-flex items-center space-x-1 ${
                            source.location_type === 'local' ? 'bg-blue-50 text-blue-700' : 'bg-indigo-50 text-indigo-700'
                          }`}>
                            {source.location_type === 'local' ? (
                              <MapPin className="w-2.5 h-2.5" />
                            ) : (
                              <Globe className="w-2.5 h-2.5" />
                            )}
                            <span>{source.location_type === 'local' ? 'Local' : 'Overseas'}</span>
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-slate-600">{source.schedule_interval}</td>
                        <td className="py-3.5 px-4 text-slate-500" title={source.last_run_at ? new Date(`${source.last_run_at}Z`).toLocaleString() : undefined}>
                          {source.last_run_at ? timeAgo(source.last_run_at) : 'Never'}
                        </td>
                        <td className="py-3.5 px-4 font-bold text-slate-900">{source.items_scraped_total}</td>
                        <td
                          className={`py-3.5 px-4 font-bold ${
                            source.success_rate == null ? 'text-slate-400' : source.success_rate >= 90 ? 'text-emerald-600' : 'text-amber-600'
                          }`}
                          title={source.runs ? `${source.runs} logged run${source.runs === 1 ? '' : 's'}` : 'Not run yet'}
                        >
                          {source.success_rate == null ? 'No runs' : `${source.success_rate}%`}
                        </td>
                        <td className="py-3.5 px-5 text-right whitespace-nowrap">
                          <button
                            onClick={() => handleTogglePause(source)}
                            className="mr-1.5 p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 border border-slate-200 inline-flex align-middle"
                            title={source.status === 'paused' ? 'Resume scheduled runs' : 'Pause scheduled runs'}
                            aria-label={source.status === 'paused' ? `Resume ${source.name}` : `Pause ${source.name}`}
                          >
                            {source.status === 'paused' ? <Play className="w-3 h-3" /> : <Pause className="w-3 h-3" />}
                          </button>
                          <button
                            onClick={() => handleTriggerScraper(source.id)}
                            disabled={runningId === source.id}
                            className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-blue-50 text-blue-700 hover:bg-blue-100 border border-blue-200 transition-colors disabled:opacity-50 inline-flex items-center space-x-1.5"
                          >
                            {runningId === source.id ? (
                              <>
                                <RefreshCw className="w-3 h-3 animate-spin" />
                                <span>Crawling…</span>
                              </>
                            ) : (
                              <>
                                <Play className="w-3 h-3" />
                                <span>Run now</span>
                              </>
                            )}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 3: MODERATION */}
          {activeTab === 'moderation' && (
            <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden space-y-4">
              <div className="p-4 border-b border-slate-100 flex items-center justify-between">
                <div className="flex items-center space-x-2 text-xs font-semibold">
                  <span className="text-slate-500">Filter By Status:</span>
                  {(['all', 'verified', 'pending'] as const).map(f => (
                    <button
                      key={f}
                      onClick={() => setModerationFilter(f)}
                      className={`px-3 py-1 rounded-lg capitalize transition-colors ${
                        moderationFilter === f
                          ? 'bg-slate-900 text-white'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                      }`}
                    >
                      {f}
                    </button>
                  ))}
                </div>

                <div className="text-xs text-slate-400 font-medium">
                  {filteredOpportunities.length} listings in review queue
                </div>
              </div>

              <div className="divide-y divide-slate-100 text-xs">
                {filteredOpportunities.map(opp => (
                  <div key={opp.id} className="p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 hover:bg-slate-50 transition-colors">
                    <div className="space-y-1">
                      <div className="flex items-center space-x-2">
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 uppercase text-slate-700">
                          {opp.category}
                        </span>
                        <span className="font-bold text-slate-900 text-sm">{opp.title}</span>
                        {opp.is_verified ? (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 flex items-center space-x-0.5">
                            <ShieldCheck className="w-3 h-3" />
                            <span>Verified</span>
                          </span>
                        ) : (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-50 text-amber-700">
                            Unverified Crawl
                          </span>
                        )}
                      </div>
                      <p className="text-slate-500">
                        {opp.organization} • {opp.province_city || opp.country} • Source: {opp.source_name}
                      </p>
                    </div>

                    <div className="flex items-center space-x-2 shrink-0">
                      <button
                        onClick={() => handleToggleVerify(opp.id)}
                        className={`px-3 py-1.5 rounded-lg font-semibold flex items-center space-x-1 transition-colors ${
                          opp.is_verified
                            ? 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                            : 'bg-emerald-600 text-white hover:bg-emerald-700'
                        }`}
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>{opp.is_verified ? 'Revoke Badge' : 'Verify Listing'}</span>
                      </button>

                      <button
                        onClick={() => setToDelete(opp)}
                        className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 border border-transparent hover:border-rose-200 transition-colors"
                        title="Delete / Take Down Listing"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TAB 4: USERS & RBAC ROLES */}
          {activeTab === 'users' && pendingUsers.length > 0 && (
            <section
              aria-labelledby="pending-requests-title"
              className="bg-amber-50/70 rounded-2xl border border-amber-200 shadow-sm overflow-hidden mb-4"
            >
              <div className="px-4 py-3 border-b border-amber-200/80">
                <h3 id="pending-requests-title" className="text-sm font-bold text-amber-900">
                  Pending approvals ({pendingUsers.length})
                </h3>
                <p className="text-[11px] text-amber-800/80">
                  These people asked for teacher or staff access at sign-up. They have student access until you decide.
                </p>
              </div>
              <ul className="divide-y divide-amber-200/70 text-xs">
                {pendingUsers.map(user => (
                  <li key={user.id} className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-bold text-slate-900">
                        {user.full_name}{' '}
                        <span className="font-semibold text-slate-500">wants</span>{' '}
                        <span className="uppercase text-amber-800">{user.requested_role}</span>
                      </p>
                      <p className="text-[11px] text-slate-500 truncate">
                        {user.email}
                        {user.field_of_study ? ` · ${user.field_of_study}` : ''}
                      </p>
                    </div>
                    <div className="flex items-center space-x-2 shrink-0">
                      <button
                        onClick={() => handleDecideRequest(user, false)}
                        disabled={decidingId === user.id}
                        className="px-3 py-1.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 font-bold disabled:opacity-50"
                      >
                        Decline
                      </button>
                      <button
                        onClick={() => handleDecideRequest(user, true)}
                        disabled={decidingId === user.id}
                        className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold flex items-center space-x-1 disabled:opacity-50"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>Approve as {user.requested_role}</span>
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {activeTab === 'users' && (
            <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden space-y-4">
              <div className="p-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div className="flex items-center space-x-2 w-full sm:w-72 bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5 text-xs">
                  <Search className="w-3.5 h-3.5 text-slate-400" />
                  <input
                    type="text"
                    placeholder="Search users by name or email..."
                    value={searchUser}
                    onChange={(e) => setSearchUser(e.target.value)}
                    className="bg-transparent text-slate-800 focus:outline-none w-full"
                  />
                </div>

                <div className="flex items-center space-x-2">
                  <span className="text-xs text-slate-500 font-semibold">Filter Role:</span>
                  <select
                    value={roleFilter}
                    onChange={(e) => setRoleFilter(e.target.value as 'all' | UserRole)}
                    className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5 text-xs text-slate-700 font-semibold focus:outline-none capitalize"
                  >
                    <option value="all">All Roles ({usersList.length})</option>
                    <option value="student">Student</option>
                    <option value="teacher">Teacher</option>
                    <option value="staff">Staff / Career Officer</option>
                    <option value="admin">Admin</option>
                    <option value="public">Public</option>
                  </select>
                </div>
              </div>

              {/* Users Table */}
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-500 uppercase tracking-wider font-bold border-b border-slate-100">
                    <tr>
                      <th className="p-4">User</th>
                      <th className="p-4">Academic / Field</th>
                      <th className="p-4">Current Role</th>
                      <th className="p-4">Change RBAC Role</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-medium text-slate-700">
                    {filteredUsers.map((user) => (
                      <tr key={user.id} className="hover:bg-slate-50/60 transition-colors">
                        <td className="p-4">
                          <div className="flex items-center space-x-3">
                            <div className="w-8 h-8 rounded-full bg-gradient-to-r from-blue-600 to-indigo-600 text-white flex items-center justify-center font-bold text-xs shadow-2xs">
                              {user.full_name.charAt(0)}
                            </div>
                            <div>
                              <span className="font-bold text-slate-900 block">{user.full_name}</span>
                              <span className="text-slate-400 text-[11px] block">{user.email}</span>
                            </div>
                          </div>
                        </td>
                        <td className="p-4">
                          <span className="text-slate-800 font-semibold block">{user.field_of_study || 'General'}</span>
                          <span className="text-slate-400 text-[11px] block">{user.education_level || 'Member'}</span>
                        </td>
                        <td className="p-4">
                          <span
                            className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider inline-flex items-center space-x-1 ${
                              user.role === 'admin'
                                ? 'bg-rose-100 text-rose-800 border border-rose-200'
                                : user.role === 'staff'
                                ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                                : user.role === 'teacher'
                                ? 'bg-purple-100 text-purple-800 border border-purple-200'
                                : 'bg-blue-100 text-blue-800 border border-blue-200'
                            }`}
                          >
                            <span>{user.role}</span>
                          </span>
                          {user.requested_role && (
                            <span className="ml-1.5 px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-200 text-[10px] font-bold uppercase">
                              Requested {user.requested_role}
                            </span>
                          )}
                        </td>
                        <td className="p-4">
                          <select
                            value={user.role}
                            onChange={(e) => handleRoleChange(user.id, e.target.value as UserRole)}
                            className="bg-white border border-slate-200 hover:border-blue-500 rounded-xl px-2.5 py-1.5 text-xs text-slate-800 font-bold focus:outline-none shadow-2xs cursor-pointer capitalize transition-colors"
                          >
                            <option value="student">Student</option>
                            <option value="teacher">Teacher</option>
                            <option value="staff">Staff</option>
                            <option value="admin">Admin</option>
                            <option value="public">Public</option>
                          </select>
                        </td>
                      </tr>
                    ))}
                    {filteredUsers.length === 0 && (
                      <tr>
                        <td colSpan={4} className="p-8 text-center text-slate-400">
                          No users matched your search criteria.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 4: ANALYTICS */}
          {activeTab === 'analytics' && (
            <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden p-6">
              <StaffAnalyticsView />
            </div>
          )}

          {/* TAB 5: AUDIT LOGS */}
          {activeTab === 'logs' && (
            <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-5 space-y-3">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                  Automated Scraper Execution Audit Trail
                </h3>
                <span className="text-xs text-slate-400">Deduplication & Extraction History</span>
              </div>

              <div className="space-y-2.5">
                {logs.length === 0 && (
                  <p className="text-center text-slate-400 py-8">No crawler runs yet. Use &quot;Run now&quot; on a source.</p>
                )}
                {logs.map(log => (
                  <div
                    key={log.id}
                    className="flex flex-col sm:flex-row sm:items-center sm:justify-between p-3.5 rounded-xl bg-slate-50 border border-slate-100 text-xs"
                  >
                    <div className="flex items-start space-x-2.5 min-w-0">
                      <RunStatusIcon status={log.status} />
                      <div className="min-w-0">
                        <span className="font-bold text-slate-900">{log.source_name}</span>
                        <span className="text-slate-400 block text-[11px]" title={new Date(`${log.started_at}Z`).toLocaleString()}>
                          {log.status} · {timeAgo(log.started_at)}
                        </span>
                        {log.error_message && (
                          <span className="block text-[11px] text-rose-700 break-words mt-0.5">{log.error_message}</span>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center space-x-4 text-slate-600 mt-2 sm:mt-0 font-medium">
                      <span>Found: <strong className="text-slate-800">{log.items_found}</strong></span>
                      <span>New: <strong className="text-emerald-700">{log.new_items}</strong></span>
                      <span>Duplicates skipped: <strong className="text-amber-700">{log.duplicates}</strong></span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </main>

      {/* Add Scraper Target Modal */}
      <AddSourceModal
        isOpen={showAddModal}
        onClose={() => setShowAddModal(false)}
        onAddSource={handleAddSource}
      />

      {/* Ingestion & Alert Rule Settings Modal */}
      <AlertSettingsModal
        isOpen={showAlertSettings}
        onClose={() => setShowAlertSettings(false)}
      />
      <ConfirmDialog
        isOpen={!!toDelete}
        title="Delete this listing?"
        message={<>&lsquo;{toDelete?.title}&rsquo; will be removed for everyone. This can&apos;t be undone.</>}
        busy={deleting}
        onConfirm={confirmDeleteOpportunity}
        onCancel={() => setToDelete(null)}
      />
    </div>
  );
}

// Admins only. The API enforces the same rule; this keeps others off a page that can't load for them.
export default function AdminPage() {
  return (
    <RoleGuard allow={['admin']}>
      <AdminPortal />
    </RoleGuard>
  );
}

function announceRun(log: ScraperLog) {
  const counts = `Found ${log.items_found}, ${log.new_items} new, ${log.duplicates} duplicate${log.duplicates === 1 ? '' : 's'} skipped.`;
  if (log.status === 'SUCCESS') toast.success(`${log.source_name}: crawl finished`, { description: counts });
  else if (log.status === 'PARTIAL') toast.warning(`${log.source_name}: some pages failed`, { description: `${counts} ${log.error_message ?? ''}` });
  else toast.error(`${log.source_name}: crawl failed`, { description: log.error_message ?? 'Unknown error' });
}

function RunStatusIcon({ status }: { status: string }) {
  if (status === 'SUCCESS') return <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" aria-label="Succeeded" />;
  if (status === 'PARTIAL') return <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" aria-label="Partly failed" />;
  return <XCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" aria-label="Failed" />;
}

function SourceStatus({ status }: { status: ScraperSource['status'] }) {
  const style = {
    active: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    paused: 'bg-slate-100 text-slate-600 border-slate-200',
    error: 'bg-rose-50 text-rose-700 border-rose-200',
  }[status];
  return (
    <span className={`px-1.5 py-0.5 rounded-full border text-[9px] font-bold uppercase ${style}`}>
      {status === 'error' ? 'last run failed' : status}
    </span>
  );
}
