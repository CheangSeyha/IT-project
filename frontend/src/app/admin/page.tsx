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
import { useLanguage, roleLabel, categoryLabel } from '@/lib/i18n';

type AdminTab = 'overview' | 'crawlers' | 'moderation' | 'users' | 'analytics' | 'logs';

const SOURCE_STATUS_KM: Record<string, string> = { active: 'សកម្ម', paused: 'បានផ្អាក', error: 'មានបញ្ហា' };
const MODERATION_KM = { all: 'ទាំងអស់', verified: 'បានផ្ទៀងផ្ទាត់', pending: 'រង់ចាំ' } as const;

const TAB_KM: Record<AdminTab, string> = {
  overview: 'ទិដ្ឋភាពទូទៅ',
  crawlers: 'ម៉ាស៊ីនប្រមូល',
  moderation: 'ការត្រួតពិនិត្យ',
  users: 'អ្នកប្រើប្រាស់',
  analytics: 'ការវិភាគ',
  logs: 'កំណត់ហេតុ',
};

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
  const { t, language, isKm } = useLanguage();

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
      toast.success(t('User role updated successfully', 'បានប្តូរតួនាទីអ្នកប្រើប្រាស់ដោយជោគជ័យ'), {
        description: t(`User role changed to ${newRole.toUpperCase()}`, `តួនាទីត្រូវបានប្តូរទៅ ${roleLabel(newRole, 'km')}`),
      });
    } catch (err) {
      toast.error(t('Failed to update user role', 'មិនអាចប្តូរតួនាទីអ្នកប្រើប្រាស់បានទេ'), {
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
      toast.success(
        approve
          ? t(`${user.full_name} is now ${user.requested_role}`, `${user.full_name} ឥឡូវជា${roleLabel(user.requested_role, 'km')}`)
          : t('Request declined', 'បានបដិសេធសំណើ'),
        {
          description: approve
            ? t('The new access applies the next time they open the app.', 'សិទ្ធិថ្មីនឹងមានប្រសិទ្ធភាពនៅពេលពួកគេបើកកម្មវិធីលើកក្រោយ។')
            : t(`${user.full_name} keeps ${user.role} access.`, `${user.full_name} រក្សាសិទ្ធិ${roleLabel(user.role, 'km')}ដដែល។`),
        }
      );
    } catch (err) {
      toast.error(t("Couldn't save that decision", 'មិនអាចរក្សាទុកការសម្រេចនោះបានទេ'), {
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
      announceRun(newLog, isKm);
    } catch {
      toast.error(t("Couldn't reach the server to start the crawl", 'មិនអាចភ្ជាប់ទៅម៉ាស៊ីនមេដើម្បីចាប់ផ្តើមការប្រមូលបានទេ'));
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
      (failed ? toast.warning : toast.success)(
        t(`Ran ${runs.length} source${runs.length === 1 ? '' : 's'}`, `បានដំណើរការប្រភព ${runs.length}`),
        {
          description: t(
            `${added} new listing${added === 1 ? '' : 's'}${failed ? `, ${failed} failed (see Logs)` : ''}.`,
            `ឱកាសថ្មី ${added}${failed ? `, បរាជ័យ ${failed} (មើលកំណត់ហេតុ)` : ''}។`
          ),
        }
      );
    } catch {
      toast.error(t('Failed to execute all crawlers', 'មិនអាចដំណើរការម៉ាស៊ីនប្រមូលទាំងអស់បានទេ'));
    } finally {
      setRunningId(null);
    }
  };

  // Throws on failure so the modal stays open and shows the server's reason.
  const handleAddSource = async (input: ScraperSourceInput) => {
    const created = await createScraperSource(input);
    setSources(prev => [...prev, created]);
    toast.success(t('Crawler source added', 'បានបន្ថែមប្រភពប្រមូល'), {
      description: t('Use "Run" to crawl it now.', 'ចុច "ដំណើរការ" ដើម្បីប្រមូលឥឡូវនេះ។'),
    });
  };

  const handleTogglePause = async (source: ScraperSource) => {
    const next = source.status === 'paused' ? 'active' : 'paused';
    try {
      const updated = await updateScraperSource(source.id, { status: next });
      setSources(prev => prev.map(s => (s.id === source.id ? { ...s, ...updated } : s)));
      toast.success(
        next === 'paused'
          ? t(`${source.name} paused`, `បានផ្អាក ${source.name}`)
          : t(`${source.name} resumed`, `បានបន្ត ${source.name}`)
      );
    } catch (err) {
      toast.error(t("Couldn't change the source", 'មិនអាចផ្លាស់ប្តូរប្រភពបានទេ'), { description: err instanceof Error ? err.message : undefined });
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
      toast.success(newStatus ? t('Listing verified & published', 'បានផ្ទៀងផ្ទាត់ & ផ្សព្វផ្សាយឱកាស') : t('Listing unverified', 'បានដកការផ្ទៀងផ្ទាត់'));
    } catch {
      toast.error(t('Failed to update verification status on server', 'មិនអាចធ្វើបច្ចុប្បន្នភាពស្ថានភាពផ្ទៀងផ្ទាត់បានទេ'));
    }
  };

  const confirmDeleteOpportunity = async () => {
    if (!toDelete) return;
    setDeleting(true);
    try {
      await deleteOpportunity(toDelete.id);
      setOpportunities(prev => prev.filter(opp => opp.id !== toDelete.id));
      toast.success(t('Opportunity removed from database', 'បានលុបឱកាសចេញពីមូលដ្ឋានទិន្នន័យ'));
      setToDelete(null);
    } catch (err) {
      toast.error(t('Failed to delete opportunity', 'មិនអាចលុបឱកាសបានទេ'), {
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
              <h1 className="font-bold text-sm text-white tracking-tight">{t('OppHub Admin', 'អ្នកគ្រប់គ្រង OppHub')}</h1>
              <p className="text-[0.75rem] text-slate-400">{t('Management & Crawlers', 'ការគ្រប់គ្រង & ម៉ាស៊ីនប្រមូល')}</p>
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
              <span>{t('Overview & KPIs', 'ទិដ្ឋភាពទូទៅ & KPI')}</span>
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
              <span>{t('Web Crawlers & Spiders', 'ម៉ាស៊ីនប្រមូលទិន្នន័យ')}</span>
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
              <span>{t('Content Moderation', 'ការត្រួតពិនិត្យខ្លឹមសារ')}</span>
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
              <span>{t('User Roles & RBAC', 'តួនាទីអ្នកប្រើប្រាស់ & RBAC')}</span>
              {pendingUsers.length > 0 && (
                <span
                  className="ml-auto min-w-[20px] h-5 px-1.5 rounded-full bg-amber-400 text-slate-900 text-[0.7rem] font-black flex items-center justify-center"
                  title={t(`${pendingUsers.length} role request(s) waiting`, `សំណើតួនាទី ${pendingUsers.length} កំពុងរង់ចាំ`)}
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
              <span>{t('Student & Search Analytics', 'ការវិភាគសិស្ស & ការស្វែងរក')}</span>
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
              <span>{t('Ingestion Audit Logs', 'កំណត់ហេតុការប្រមូលទិន្នន័យ')}</span>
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
            <span>{t('Return to Client Portal', 'ត្រឡប់ទៅទំព័រអ្នកប្រើប្រាស់')}</span>
          </Link>
        </div>
      </aside>

      {/* Main Admin Content */}
      <main className="flex-1 flex flex-col min-w-0 overflow-y-auto">
        {/* Top Header Bar */}
        <header className="bg-white border-b border-slate-200/80 px-6 py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 sticky top-0 z-10">
          <div>
            <div className="flex items-center space-x-2 text-xs text-slate-400 font-medium">
              <span>{t('Admin Console', 'ផ្ទាំងអ្នកគ្រប់គ្រង')}</span>
              <span>/</span>
              <span className="capitalize text-slate-700 font-semibold">{isKm ? TAB_KM[activeTab] : activeTab}</span>
            </div>
            <h2 className="text-lg font-bold text-slate-900 capitalize mt-0.5">
              {activeTab === 'overview' && t('System Health & Crawl Metrics', 'សុខភាពប្រព័ន្ធ & ស្ថិតិការប្រមូល')}
              {activeTab === 'crawlers' && t('Scraper Sources & Automated Pipeline', 'ប្រភពប្រមូល & ដំណើរការស្វ័យប្រវត្ត')}
              {activeTab === 'moderation' && t('Listing Moderation & Verification', 'ការត្រួតពិនិត្យ & ផ្ទៀងផ្ទាត់ឱកាស')}
              {activeTab === 'analytics' && t('Engagement & Keyword Intelligence', 'ការចូលរួម & ការវិភាគពាក្យគន្លឹះ')}
              {activeTab === 'logs' && t('Crawler Ingestion History & Deduplication', 'ប្រវត្តិការប្រមូល & ការលុបទិន្នន័យស្ទួន')}
            </h2>
          </div>

          <div className="flex items-center space-x-2.5">
            <div className="flex items-center space-x-1.5 px-3 py-1.5 bg-emerald-50 text-emerald-700 border border-emerald-200/80 rounded-xl text-xs font-semibold shadow-2xs">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              <span>{t(`${activeSourcesCount} Spiders Active`, `ម៉ាស៊ីនប្រមូលសកម្ម ${activeSourcesCount}`)}</span>
            </div>

            {/* Ingestion & Alert Rules Settings Button */}
            <button
              onClick={() => setShowAlertSettings(true)}
              className="px-3 py-1.5 bg-white hover:bg-slate-50 text-slate-700 hover:text-slate-900 border border-slate-200/80 rounded-xl text-xs font-semibold flex items-center space-x-1.5 shadow-2xs transition-all cursor-pointer"
              title={t('Update Alert & Ingestion Rules', 'កែប្រែច្បាប់ជូនដំណឹង & ការប្រមូល')}
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-slate-600" />
              <span className="hidden md:inline text-xs">{t('Update Rules', 'កែប្រែច្បាប់')}</span>
            </button>

            {/* Notification Bell with Dropdown */}
            <div className="relative">
              <button
                onClick={() => setShowNotifications(!showNotifications)}
                className="px-3 py-1.5 bg-white hover:bg-slate-50 text-slate-700 hover:text-slate-900 border border-slate-200/80 rounded-xl text-xs font-semibold flex items-center space-x-1.5 shadow-2xs transition-all relative cursor-pointer"
                title={t('System Pipeline & Ingestion Alerts', 'ការជូនដំណឹងប្រព័ន្ធ & ការប្រមូល')}
              >
                <Bell className="w-3.5 h-3.5 text-slate-600" />
                <span className="hidden md:inline text-xs">{t('Alerts', 'ការជូនដំណឹង')}</span>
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
                <span>{t('Add Source URL', 'បន្ថែម URL ប្រភព')}</span>
              </button>
            )}

            <button
              onClick={handleRunAllScrapers}
              disabled={runningId === -1}
              className="px-3.5 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-semibold flex items-center space-x-1.5 transition-all disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${runningId === -1 ? 'animate-spin' : ''}`} />
              <span>{runningId === -1 ? t('Running Pipeline...', 'កំពុងដំណើរការ...') : t('Run All Spiders', 'ដំណើរការទាំងអស់')}</span>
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
                  <span className="text-xs font-medium text-slate-500 block">{t('Active Target Sources', 'ប្រភពសកម្ម')}</span>
                  <span className="text-2xl font-black text-slate-900 mt-1 block">{activeSourcesCount}</span>
                  <span className="text-[0.75rem] text-slate-500 font-semibold mt-1 block">
                    {t(`of ${sources.length} configured`, `ក្នុងចំណោម ${sources.length} ដែលបានកំណត់`)}
                  </span>
                </div>

                <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-sm">
                  <span className="text-xs font-medium text-slate-500 block">{t('Total Opportunities Ingested', 'ឱកាសដែលបានប្រមូលសរុប')}</span>
                  <span className="text-2xl font-black text-blue-600 mt-1 block">{totalScraped}</span>
                  <span className="text-[0.75rem] text-slate-400 font-medium mt-1 block">{t('Across Cambodia & Abroad', 'ទូទាំងកម្ពុជា & ក្រៅប្រទេស')}</span>
                </div>

                <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-sm">
                  <span className="text-xs font-medium text-slate-500 block">{t('Deduplication Efficiency', 'ប្រសិទ្ធភាពលុបទិន្នន័យស្ទួន')}</span>
                  <span className="text-2xl font-black text-indigo-600 mt-1 block">{dedupEfficiency}</span>
                  <span className="text-[0.75rem] text-slate-400 font-medium mt-1 block">
                    {t('Duplicates skipped across crawler runs', 'ទិន្នន័យស្ទួនដែលបានរំលងក្នុងការប្រមូល')}
                  </span>
                </div>

                <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-sm">
                  <span className="text-xs font-medium text-slate-500 block">{t('Verified Institutional Posts', 'ការបង្ហោះដែលបានផ្ទៀងផ្ទាត់ដោយស្ថាប័ន')}</span>
                  <span className="text-2xl font-black text-emerald-600 mt-1 block">
                    {opportunities.filter(o => o.is_verified).length}
                  </span>
                  <span className="text-[0.75rem] text-slate-400 font-medium mt-1 block">{t('Authenticated partners', 'ដៃគូដែលបានផ្ទៀងផ្ទាត់')}</span>
                </div>
              </div>

              {/* Spider Health Quick Matrix */}
              <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-5 space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                  <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                    {t('Crawler Pipeline Operational Status', 'ស្ថានភាពដំណើរការម៉ាស៊ីនប្រមូល')}
                  </h3>
                  <span className="text-xs text-slate-400">{t('Strict robots.txt Rate-Limiting Enforced', 'អនុវត្តការកំណត់ល្បឿនតាម robots.txt យ៉ាងតឹងរ៉ឹង')}</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
                  {sources.length > 0 ? (
                    sources.map((src) => (
                      <div key={src.id} className="p-4 rounded-xl bg-slate-50 border border-slate-100 space-y-1.5">
                        <div className="flex items-center justify-between">
                          <span className="text-slate-400 block font-medium capitalize">
                            {isKm ? `ម៉ាស៊ីនប្រមូល${categoryLabel(src.category, 'km')}` : `${src.category} Spider`}
                          </span>
                          <span className={`inline-flex items-center px-1.5 py-0.5 rounded text-[0.7rem] font-semibold ${
                            src.status === 'active' ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-700'
                          }`}>
                            {isKm ? SOURCE_STATUS_KM[src.status] ?? src.status : src.status}
                          </span>
                        </div>
                        <span className="font-bold text-slate-800 text-sm block truncate">{src.name}</span>
                        <span className="text-blue-700 font-semibold block">
                          {t('Schedule:', 'កាលវិភាគ៖')} {src.schedule_interval} •{' '}
                          {t(`${src.items_scraped_total} ingested`, `ប្រមូលបាន ${src.items_scraped_total}`)}
                        </span>
                      </div>
                    ))
                  ) : (
                    <div className="col-span-full py-4 text-center text-slate-400 text-xs">
                      {t('No crawlers configured yet.', 'មិនទាន់មានម៉ាស៊ីនប្រមូលនៅឡើយទេ។')}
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
                    placeholder={t('Search scraper source or URL...', 'ស្វែងរកប្រភព ឬ URL...')}
                    value={searchCrawler}
                    onChange={(e) => setSearchCrawler(e.target.value)}
                    className="bg-transparent text-slate-800 focus:outline-none w-full"
                  />
                </div>

                <div className="text-xs text-slate-400 font-medium">
                  {t(`Showing ${filteredSources.length} configured endpoints`, `បង្ហាញប្រភព ${filteredSources.length} ដែលបានកំណត់`)}
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs text-slate-700">
                  <thead className="bg-slate-50 text-slate-500 font-semibold border-b border-slate-100">
                    <tr>
                      <th className="py-3 px-5">{t('Source & Target URL', 'ប្រភព & URL គោលដៅ')}</th>
                      <th className="py-3 px-4">{t('Category', 'ប្រភេទ')}</th>
                      <th className="py-3 px-4">{t('Scope', 'វិសាលភាព')}</th>
                      <th className="py-3 px-4">{t('Schedule', 'កាលវិភាគ')}</th>
                      <th className="py-3 px-4">{t('Last Run', 'ដំណើរការចុងក្រោយ')}</th>
                      <th className="py-3 px-4">{t('Total Ingested', 'ប្រមូលបានសរុប')}</th>
                      <th className="py-3 px-4">{t('Success Rate', 'អត្រាជោគជ័យ')}</th>
                      <th className="py-3 px-5 text-right">{t('Actions', 'សកម្មភាព')}</th>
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
                            className="text-[0.75rem] text-blue-600 hover:underline truncate max-w-xs block flex items-center space-x-1"
                          >
                            <span>{source.target_url}</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                          <span className="text-[0.7rem] text-slate-400">
                            {source.parser === 'rss' ? t('RSS / Atom feed', 'RSS / Atom feed') : source.parser === 'jsonld' ? t('JobPosting pages', 'ទំព័រ JobPosting') : t('Auto-detect', 'រកស្វ័យប្រវត្ត')}
                            {t(` · up to ${source.max_items} per run`, ` · រហូតដល់ ${source.max_items} ក្នុងមួយដំណើរការ`)}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 capitalize font-semibold">{categoryLabel(source.category, language)}</td>
                        <td className="py-3.5 px-4">
                          <span className={`px-2 py-0.5 rounded-full text-[0.7rem] font-bold inline-flex items-center space-x-1 ${
                            source.location_type === 'local' ? 'bg-blue-50 text-blue-700' : 'bg-indigo-50 text-indigo-700'
                          }`}>
                            {source.location_type === 'local' ? (
                              <MapPin className="w-3 h-3" />
                            ) : (
                              <Globe className="w-3 h-3" />
                            )}
                            <span>{source.location_type === 'local' ? t('Local', 'ក្នុងស្រុក') : t('Overseas', 'ក្រៅប្រទេស')}</span>
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-slate-600">{source.schedule_interval}</td>
                        <td className="py-3.5 px-4 text-slate-500" title={source.last_run_at ? new Date(`${source.last_run_at}Z`).toLocaleString(isKm ? 'km-KH' : 'en-US') : undefined}>
                          {source.last_run_at ? timeAgo(source.last_run_at, undefined, language) : t('Never', 'មិនទាន់ធ្លាប់')}
                        </td>
                        <td className="py-3.5 px-4 font-bold text-slate-900">{source.items_scraped_total}</td>
                        <td
                          className={`py-3.5 px-4 font-bold ${
                            source.success_rate == null ? 'text-slate-400' : source.success_rate >= 90 ? 'text-emerald-600' : 'text-amber-600'
                          }`}
                          title={source.runs ? t(`${source.runs} logged run${source.runs === 1 ? '' : 's'}`, `បានកត់ត្រា ${source.runs} ដង`) : t('Not run yet', 'មិនទាន់ដំណើរការ')}
                        >
                          {source.success_rate == null ? t('No runs', 'គ្មានដំណើរការ') : `${source.success_rate}%`}
                        </td>
                        <td className="py-3.5 px-5 text-right whitespace-nowrap">
                          <button
                            onClick={() => handleTogglePause(source)}
                            className="mr-1.5 p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 border border-slate-200 inline-flex align-middle"
                            title={source.status === 'paused' ? t('Resume scheduled runs', 'បន្តដំណើរការតាមកាលវិភាគ') : t('Pause scheduled runs', 'ផ្អាកដំណើរការតាមកាលវិភាគ')}
                            aria-label={
                              source.status === 'paused'
                                ? t(`Resume ${source.name}`, `បន្ត ${source.name}`)
                                : t(`Pause ${source.name}`, `ផ្អាក ${source.name}`)
                            }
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
                                <span>{t('Crawling…', 'កំពុងប្រមូល…')}</span>
                              </>
                            ) : (
                              <>
                                <Play className="w-3 h-3" />
                                <span>{t('Run now', 'ដំណើរការឥឡូវ')}</span>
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
                  <span className="text-slate-500">{t('Filter By Status:', 'ត្រងតាមស្ថានភាព៖')}</span>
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
                      {isKm ? MODERATION_KM[f] : f}
                    </button>
                  ))}
                </div>

                <div className="text-xs text-slate-400 font-medium">
                  {t(`${filteredOpportunities.length} listings in review queue`, `ឱកាស ${filteredOpportunities.length} កំពុងរង់ចាំពិនិត្យ`)}
                </div>
              </div>

              <div className="divide-y divide-slate-100 text-xs">
                {filteredOpportunities.map(opp => (
                  <div key={opp.id} className="p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 hover:bg-slate-50 transition-colors">
                    <div className="space-y-1">
                      <div className="flex items-center space-x-2">
                        <span className="text-[0.7rem] font-bold px-2 py-0.5 rounded-full bg-slate-100 uppercase text-slate-700">
                          {categoryLabel(opp.category, language)}
                        </span>
                        <span className="font-bold text-slate-900 text-sm">{opp.title}</span>
                        {opp.is_verified ? (
                          <span className="text-[0.7rem] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 flex items-center space-x-0.5">
                            <ShieldCheck className="w-3 h-3" />
                            <span>{t('Verified', 'បានផ្ទៀងផ្ទាត់')}</span>
                          </span>
                        ) : (
                          <span className="text-[0.7rem] font-bold px-2 py-0.5 rounded-full bg-amber-50 text-amber-700">
                            {t('Unverified Crawl', 'មិនទាន់ផ្ទៀងផ្ទាត់')}
                          </span>
                        )}
                      </div>
                      <p className="text-slate-500">
                        {opp.organization} • {opp.province_city || opp.country} • {t('Source:', 'ប្រភព៖')} {opp.source_name}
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
                        <span>{opp.is_verified ? t('Revoke Badge', 'ដកស្លាក') : t('Verify Listing', 'ផ្ទៀងផ្ទាត់ឱកាស')}</span>
                      </button>

                      <button
                        onClick={() => setToDelete(opp)}
                        className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 border border-transparent hover:border-rose-200 transition-colors"
                        title={t('Delete / Take Down Listing', 'លុប / ដកឱកាសចេញ')}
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
                  {t('Pending approvals', 'សំណើរង់ចាំការអនុម័ត')} ({pendingUsers.length})
                </h3>
                <p className="text-[0.75rem] text-amber-800/80">
                  {t('These people asked for teacher or staff access at sign-up. They have student access until you decide.', 'អ្នកទាំងនេះបានស្នើសិទ្ធិគ្រូ ឬបុគ្គលិកពេលចុះឈ្មោះ។ ពួកគេមានសិទ្ធិសិស្សរហូតដល់អ្នកសម្រេច។')}
                </p>
              </div>
              <ul className="divide-y divide-amber-200/70 text-xs">
                {pendingUsers.map(user => (
                  <li key={user.id} className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-bold text-slate-900">
                        {user.full_name}{' '}
                        <span className="font-semibold text-slate-500">{t('wants', 'ស្នើសុំសិទ្ធិ')}</span>{' '}
                        <span className="uppercase text-amber-800">{roleLabel(user.requested_role ?? '', language)}</span>
                      </p>
                      <p className="text-[0.75rem] text-slate-500 truncate">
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
                        {t('Decline', 'បដិសេធ')}
                      </button>
                      <button
                        onClick={() => handleDecideRequest(user, true)}
                        disabled={decidingId === user.id}
                        className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold flex items-center space-x-1 disabled:opacity-50"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>{t(`Approve as ${user.requested_role}`, `អនុម័តជា${roleLabel(user.requested_role ?? '', 'km')}`)}</span>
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
                    placeholder={t('Search users by name or email...', 'ស្វែងរកអ្នកប្រើតាមឈ្មោះ ឬអ៊ីមែល...')}
                    value={searchUser}
                    onChange={(e) => setSearchUser(e.target.value)}
                    className="bg-transparent text-slate-800 focus:outline-none w-full"
                  />
                </div>

                <div className="flex items-center space-x-2">
                  <span className="text-xs text-slate-500 font-semibold">{t('Filter Role:', 'ត្រងតួនាទី៖')}</span>
                  <select
                    value={roleFilter}
                    onChange={(e) => setRoleFilter(e.target.value as 'all' | UserRole)}
                    className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5 text-xs text-slate-700 font-semibold focus:outline-none capitalize"
                  >
                    <option value="all">{t('All Roles', 'គ្រប់តួនាទី')} ({usersList.length})</option>
                    <option value="student">{roleLabel('student', language)}</option>
                    <option value="teacher">{roleLabel('teacher', language)}</option>
                    <option value="staff">{t('Staff / Career Officer', 'បុគ្គលិក / មន្ត្រីការងារ')}</option>
                    <option value="admin">{roleLabel('admin', language)}</option>
                    <option value="public">{roleLabel('public', language)}</option>
                  </select>
                </div>
              </div>

              {/* Users Table */}
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-500 uppercase tracking-wider font-bold border-b border-slate-100">
                    <tr>
                      <th className="p-4">{t('User', 'អ្នកប្រើប្រាស់')}</th>
                      <th className="p-4">{t('Academic / Field', 'ការសិក្សា / ជំនាញ')}</th>
                      <th className="p-4">{t('Current Role', 'តួនាទីបច្ចុប្បន្ន')}</th>
                      <th className="p-4">{t('Change RBAC Role', 'ប្តូរតួនាទី RBAC')}</th>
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
                              <span className="text-slate-400 text-[0.75rem] block">{user.email}</span>
                            </div>
                          </div>
                        </td>
                        <td className="p-4">
                          <span className="text-slate-800 font-semibold block">{user.field_of_study || t('General', 'ទូទៅ')}</span>
                          <span className="text-slate-400 text-[0.75rem] block">{user.education_level || t('Member', 'សមាជិក')}</span>
                        </td>
                        <td className="p-4">
                          <span
                            className={`px-2.5 py-1 rounded-full text-[0.7rem] font-bold uppercase tracking-wider inline-flex items-center space-x-1 ${
                              user.role === 'admin'
                                ? 'bg-rose-100 text-rose-800 border border-rose-200'
                                : user.role === 'staff'
                                ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                                : user.role === 'teacher'
                                ? 'bg-purple-100 text-purple-800 border border-purple-200'
                                : 'bg-blue-100 text-blue-800 border border-blue-200'
                            }`}
                          >
                            <span>{roleLabel(user.role, language)}</span>
                          </span>
                          {user.requested_role && (
                            <span className="ml-1.5 px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-200 text-[0.7rem] font-bold uppercase">
                              {t(`Requested ${user.requested_role}`, `ស្នើ${roleLabel(user.requested_role, 'km')}`)}
                            </span>
                          )}
                        </td>
                        <td className="p-4">
                          <select
                            value={user.role}
                            onChange={(e) => handleRoleChange(user.id, e.target.value as UserRole)}
                            className="bg-white border border-slate-200 hover:border-blue-500 rounded-xl px-2.5 py-1.5 text-xs text-slate-800 font-bold focus:outline-none shadow-2xs cursor-pointer capitalize transition-colors"
                          >
                            <option value="student">{roleLabel('student', language)}</option>
                            <option value="teacher">{roleLabel('teacher', language)}</option>
                            <option value="staff">{roleLabel('staff', language)}</option>
                            <option value="admin">{roleLabel('admin', language)}</option>
                            <option value="public">{roleLabel('public', language)}</option>
                          </select>
                        </td>
                      </tr>
                    ))}
                    {filteredUsers.length === 0 && (
                      <tr>
                        <td colSpan={4} className="p-8 text-center text-slate-400">
                          {t('No users matched your search criteria.', 'គ្មានអ្នកប្រើប្រាស់ត្រូវនឹងការស្វែងរករបស់អ្នកទេ។')}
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
                  {t('Automated Scraper Execution Audit Trail', 'កំណត់ត្រាដំណើរការម៉ាស៊ីនប្រមូលស្វ័យប្រវត្ត')}
                </h3>
                <span className="text-xs text-slate-400">{t('Deduplication & Extraction History', 'ប្រវត្តិការលុបស្ទួន & ការទាញយក')}</span>
              </div>

              <div className="space-y-2.5">
                {logs.length === 0 && (
                  <p className="text-center text-slate-400 py-8">
                    {t('No crawler runs yet. Use "Run now" on a source.', 'មិនទាន់មានការប្រមូលនៅឡើយទេ។ ចុច "ដំណើរការឥឡូវ" លើប្រភពណាមួយ។')}
                  </p>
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
                        <span className="text-slate-400 block text-[0.75rem]" title={new Date(`${log.started_at}Z`).toLocaleString(isKm ? 'km-KH' : 'en-US')}>
                          {isKm ? RUN_STATUS_KM[log.status] ?? log.status : log.status} · {timeAgo(log.started_at, undefined, language)}
                        </span>
                        {log.error_message && (
                          <span className="block text-[0.75rem] text-rose-700 break-words mt-0.5">{log.error_message}</span>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center space-x-4 text-slate-600 mt-2 sm:mt-0 font-medium">
                      <span>{t('Found:', 'រកឃើញ៖')} <strong className="text-slate-800">{log.items_found}</strong></span>
                      <span>{t('New:', 'ថ្មី៖')} <strong className="text-emerald-700">{log.new_items}</strong></span>
                      <span>{t('Duplicates skipped:', 'ស្ទួនដែលបានរំលង៖')} <strong className="text-amber-700">{log.duplicates}</strong></span>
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
        title={t('Delete this listing?', 'លុបឱកាសនេះ?')}
        message={
          <>
            &lsquo;{toDelete?.title}&rsquo;{' '}
            {t("will be removed for everyone. This can't be undone.", 'នឹងត្រូវបានលុបសម្រាប់អ្នកទាំងអស់គ្នា។ មិនអាចត្រឡប់វិញបានទេ។')}
          </>
        }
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

function announceRun(log: ScraperLog, km = false) {
  const counts = km
    ? `រកឃើញ ${log.items_found}, ថ្មី ${log.new_items}, រំលងស្ទួន ${log.duplicates}។`
    : `Found ${log.items_found}, ${log.new_items} new, ${log.duplicates} duplicate${log.duplicates === 1 ? '' : 's'} skipped.`;
  if (log.status === 'SUCCESS') {
    toast.success(km ? `${log.source_name}៖ ប្រមូលរួចរាល់` : `${log.source_name}: crawl finished`, { description: counts });
  } else if (log.status === 'PARTIAL') {
    toast.warning(km ? `${log.source_name}៖ ទំព័រខ្លះបរាជ័យ` : `${log.source_name}: some pages failed`, {
      description: `${counts} ${log.error_message ?? ''}`,
    });
  } else {
    toast.error(km ? `${log.source_name}៖ ការប្រមូលបរាជ័យ` : `${log.source_name}: crawl failed`, {
      description: log.error_message ?? (km ? 'កំហុសមិនស្គាល់' : 'Unknown error'),
    });
  }
}

const RUN_STATUS_KM: Record<string, string> = { SUCCESS: 'ជោគជ័យ', PARTIAL: 'ជោគជ័យខ្លះ', ERROR: 'បរាជ័យ' };

function RunStatusIcon({ status }: { status: string }) {
  const { t } = useLanguage();
  if (status === 'SUCCESS') return <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" aria-label={t('Succeeded', 'ជោគជ័យ')} />;
  if (status === 'PARTIAL') return <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" aria-label={t('Partly failed', 'បរាជ័យខ្លះ')} />;
  return <XCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" aria-label={t('Failed', 'បរាជ័យ')} />;
}

function SourceStatus({ status }: { status: ScraperSource['status'] }) {
  const { t, isKm } = useLanguage();
  const style = {
    active: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    paused: 'bg-slate-100 text-slate-600 border-slate-200',
    error: 'bg-rose-50 text-rose-700 border-rose-200',
  }[status];
  return (
    <span className={`px-1.5 py-0.5 rounded-full border text-[0.65rem] font-bold uppercase ${style}`}>
      {status === 'error' ? t('last run failed', 'ដំណើរការចុងក្រោយបរាជ័យ') : isKm ? SOURCE_STATUS_KM[status] : status}
    </span>
  );
}
