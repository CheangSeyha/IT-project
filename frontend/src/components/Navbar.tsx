'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { motion } from 'framer-motion';
import { UserRole, LocationType, Language, User } from '@/types';
import { getStoredUser, logoutUser } from '@/services/api';
import { useLanguage, roleLabel } from '@/lib/i18n';
import {
  Globe,
  Languages,
  Compass,
  LayoutDashboard,
  GraduationCap,
  ArrowRight,
  LogIn,
  LogOut,
  Menu,
  X,
} from 'lucide-react';

interface NavbarProps {
  currentView?: 'opportunities' | 'tracker' | 'curation';
  setCurrentView?: (view: 'opportunities' | 'tracker' | 'curation') => void;
  activeRole?: UserRole;
  setActiveRole?: (role: UserRole) => void;
  bookmarkCount?: number;
  locationScope?: LocationType | 'all';
  setLocationScope?: (scope: LocationType | 'all') => void;
  language?: Language;
  setLanguage?: (lang: Language) => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  currentView,
  setCurrentView,
  bookmarkCount = 0,
}) => {
  const pathname = usePathname();
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  // The language is app-wide (LanguageProvider), so the toggle works the same on every page.
  const { language: activeLang, toggleLanguage: handleToggleLanguage, t } = useLanguage();

  const activeTab: 'opportunities' | 'tracker' | 'curation' | null =
    pathname === '/applications'
      ? 'tracker'
      : pathname === '/curated'
      ? 'curation'
      : !pathname || pathname === '/'
      ? currentView ?? 'opportunities'
      : null;

  useEffect(() => {
    setCurrentUser(getStoredUser());
  }, []);

  const handleLogout = () => {
    logoutUser();
    setCurrentUser(null);
  };

  const navItems = [
    {
      id: 'opportunities' as const,
      label: activeLang === 'km' ? 'ស្វែងរកឱកាស' : 'Explore Catalog',
      icon: Compass,
      color: 'text-blue-600',
      href: '/',
    },
    {
      id: 'tracker' as const,
      label: activeLang === 'km' ? 'កម្មវិធីតាមដាន' : 'My Applications',
      icon: LayoutDashboard,
      color: 'text-purple-600',
      badge: bookmarkCount > 0 ? bookmarkCount : null,
      href: '/applications',
    },
    {
      id: 'curation' as const,
      label: activeLang === 'km' ? 'ការណែនាំពីសាស្ត្រាចារ្យ' : 'Curated Lists',
      icon: GraduationCap,
      color: 'text-emerald-600',
      href: '/curated',
    },
  ];

  return (
    <header className="sticky top-0 z-40 bg-white/80 backdrop-blur-xl border-b border-slate-200/70 transition-colors">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16 gap-2">
          {/* Brand Logo */}
          <Link
            href="/"
            className="flex items-center space-x-2 sm:space-x-3 cursor-pointer min-w-0 shrink group select-none"
            onClick={() => {
              setCurrentView?.('opportunities');
              setMobileMenuOpen(false);
            }}
          >
            <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-blue-600 via-indigo-600 to-violet-600 flex items-center justify-center text-white shrink-0 shadow-md shadow-blue-500/20 group-hover:scale-105 group-hover:shadow-blue-500/30 transition-all duration-200">
              <Globe className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center space-x-1.5">
                <span className="font-extrabold text-sm sm:text-base tracking-tight text-slate-900 group-hover:text-blue-600 transition-colors truncate">
                  OpportunityHub
                </span>
                <span className="hidden sm:inline-flex text-[0.7rem] font-bold px-1.5 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200/80">
                  KH
                </span>
              </div>
              <p className="text-[0.75rem] text-slate-500 font-medium hidden sm:block">
                {activeLang === 'km' ? 'ការងារ កម្មសិក្សា & អាហារូបករណ៍' : 'Cambodia & Overseas Pipeline'}
              </p>
            </div>
          </Link>

          {/* Centered Navigation Tabs */}
          <nav className="hidden md:flex items-center space-x-1 bg-slate-100/80 p-1 rounded-2xl text-xs font-semibold border border-slate-200/60 shadow-2xs">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <Link
                  key={item.id}
                  href={item.href}
                  onClick={() => {
                    setCurrentView?.(item.id);
                    setMobileMenuOpen(false);
                  }}
                  className={`relative px-3.5 py-1.5 rounded-xl transition-all flex items-center space-x-1.5 ${
                    isActive ? 'text-slate-900 font-bold' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {isActive && (
                    <motion.div
                      layoutId="navbar-tab-indicator"
                      className="absolute inset-0 bg-white rounded-xl shadow-xs border border-slate-200/80 -z-10"
                      transition={{ type: 'spring', stiffness: 450, damping: 35 }}
                    />
                  )}
                  <Icon className={`w-3.5 h-3.5 ${item.color}`} />
                  <span>{item.label}</span>
                  {item.badge !== null && item.badge !== undefined && (
                    <span className="w-4 h-4 rounded-full bg-blue-600 text-white text-[0.7rem] flex items-center justify-center font-bold ml-0.5 shadow-xs">
                      {item.badge}
                    </span>
                  )}
                </Link>
              );
            })}
          </nav>

          {/* Right Tools & Actions (Clean, minimal, high-end) */}
          <div className="flex items-center space-x-1.5 sm:space-x-3 shrink-0">
            {/* Language Switcher */}
            <button
              onClick={handleToggleLanguage}
              title={t('Switch to Khmer', 'ប្តូរទៅភាសាអង់គ្លេស')}
              aria-label={t('Switch to Khmer', 'ប្តូរទៅភាសាអង់គ្លេស')}
              className="px-2 sm:px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold transition-colors inline-flex items-center space-x-1 sm:space-x-1.5 border border-slate-200/60"
            >
              <Languages className="w-3.5 h-3.5 text-slate-500" />
              <span>{activeLang === 'en' ? 'ខ្មែរ' : 'EN'}</span>
            </button>

            {/* Clean Divider */}
            <div className="h-5 w-[1px] bg-slate-200 hidden sm:block mx-0.5" />

            {/* Sign In / User Profile */}
            {currentUser ? (
              <>
                <Link
                  href="/profile"
                  className="md:hidden flex items-center space-x-1.5 bg-slate-100/90 px-2 py-1 rounded-xl border border-slate-200/70 text-xs"
                  title={t('View Skill Profile & Alerts', 'មើលប្រវត្តិរូបជំនាញ & ការជូនដំណឹង')}
                >
                  <div className="w-6 h-6 rounded-full bg-gradient-to-r from-blue-600 to-indigo-600 text-white flex items-center justify-center text-[0.7rem] font-bold shadow-2xs">
                    {currentUser.full_name.charAt(0)}
                  </div>
                  <span className="text-[0.65rem] px-1.5 py-0.5 rounded-full bg-blue-100 text-blue-800 font-bold uppercase hidden xs:inline">
                    {roleLabel(currentUser.role, activeLang)}
                  </span>
                </Link>

                <div className="hidden md:flex items-center space-x-2 bg-slate-100/90 pl-2.5 pr-1.5 py-1 rounded-xl border border-slate-200/70 text-xs">
                  <Link
                    href="/profile"
                    className="flex items-center space-x-1.5 hover:opacity-80 transition-opacity"
                    title={t('View Skill Profile & Alerts', 'មើលប្រវត្តិរូបជំនាញ & ការជូនដំណឹង')}
                  >
                    <div className="w-5 h-5 rounded-full bg-gradient-to-r from-blue-600 to-indigo-600 text-white flex items-center justify-center text-[0.7rem] font-bold shadow-2xs">
                      {currentUser.full_name.charAt(0)}
                    </div>
                    <span className="font-bold text-slate-800 max-w-[90px] truncate hidden sm:inline">
                      {currentUser.full_name}
                    </span>
                    <span className="text-[0.65rem] px-1.5 py-0.2 rounded-full bg-blue-100 text-blue-800 font-bold uppercase">
                      {roleLabel(currentUser.role, activeLang)}
                    </span>
                    {currentUser.requested_role && (
                      <span
                        className="text-[0.65rem] px-1.5 py-0.2 rounded-full bg-amber-100 text-amber-800 font-bold uppercase hidden sm:inline"
                        title={t(
                          `Your ${currentUser.requested_role} access is waiting for admin approval`,
                          `សិទ្ធិ${roleLabel(currentUser.requested_role, 'km')}របស់អ្នកកំពុងរង់ចាំការអនុម័តពីអ្នកគ្រប់គ្រង`
                        )}
                      >
                        {t(`${currentUser.requested_role} pending`, `${roleLabel(currentUser.requested_role, 'km')} កំពុងរង់ចាំ`)}
                      </span>
                    )}
                  </Link>

                  {currentUser.role === 'admin' && (
                    <Link
                      href="/admin"
                      className="px-2 py-1 text-[11px] font-bold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200/80 rounded-lg transition-colors ml-0.5 flex items-center space-x-1"
                      title="Open Admin Console"
                    >
                      <span>Admin</span>
                      <ArrowRight className="w-3 h-3" />
                    </Link>
                  )}
                  {currentUser.role === 'staff' && (
                    <Link
                      href="/staff"
                      className="px-2 py-1 text-[11px] font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200/80 rounded-lg transition-colors ml-0.5 flex items-center space-x-1"
                      title="Open Career Officer Portal"
                    >
                      <span>Staff</span>
                      <ArrowRight className="w-3 h-3" />
                    </Link>
                  )}
                  {currentUser.role === 'teacher' && (
                    <Link
                      href="/teacher"
                      className="px-2 py-1 text-[11px] font-bold text-purple-700 bg-purple-50 hover:bg-purple-100 border border-purple-200/80 rounded-lg transition-colors ml-0.5 flex items-center space-x-1"
                      title="Open Teacher Portal"
                    >
                      <span>Teacher</span>
                      <ArrowRight className="w-3 h-3" />
                    </Link>
                  )}
                  {(currentUser.role === 'student' || currentUser.role === 'public') && (
                    <Link
                      href="/profile"
                      className="px-2 py-1 text-[11px] font-bold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200/80 rounded-lg transition-colors ml-0.5 flex items-center space-x-1"
                      title="Skill Profile & Alerts"
                    >
                      <span>Profile</span>
                      <ArrowRight className="w-3 h-3" />
                    </Link>
                  )}
                  <button
                    onClick={handleLogout}
                    className="p-1 text-slate-400 hover:text-rose-600 hover:bg-white rounded-lg transition-colors ml-1"
                    title={t('Sign Out', 'ចាកចេញ')}
                  >
                    <LogOut className="w-3.5 h-3.5" />
                  </button>
                </div>
              </>
            ) : (
              /* Enhanced Modern Fancy Sign In Button */
              <div className="relative group">
                {/* Ambient glowing border halo */}
                <div className="absolute -inset-0.5 bg-gradient-to-r from-blue-600 via-indigo-600 to-violet-600 rounded-xl blur-xs opacity-50 group-hover:opacity-90 transition duration-300 -z-10" />

                <Link
                  href="/login"
                  className="relative flex items-center space-x-1.5 sm:space-x-2 px-2.5 sm:px-4 py-1.5 bg-gradient-to-r from-blue-600 via-indigo-600 to-blue-600 hover:from-blue-700 hover:to-indigo-700 text-white rounded-xl text-xs font-bold shadow-sm hover:shadow-md hover:shadow-blue-500/25 active:scale-95 transition-all duration-200 whitespace-nowrap"
                >
                  <LogIn className="w-3.5 h-3.5 text-blue-100 group-hover:scale-110 transition-transform" />
                  <span>{activeLang === 'km' ? 'ចូលគណនី' : 'Sign In'}</span>
                  <ArrowRight className="w-3 h-3 text-blue-200 group-hover:translate-x-0.5 transition-transform hidden sm:inline" />
                </Link>
              </div>
            )}

            {/* Mobile Menu Toggle */}
            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-label={t('Toggle navigation menu', 'បើក ឬបិទម៉ឺនុយ')}
              aria-expanded={mobileMenuOpen}
              className="md:hidden p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200/60 transition-colors"
            >
              {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </div>

      {/* Responsive Mobile Navigation Panel */}
      {mobileMenuOpen && (
        <div className="md:hidden border-t border-slate-200/80 bg-white/95 backdrop-blur-xl px-4 py-3 space-y-2">
          <nav className="space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <Link
                  key={item.id}
                  href={item.href}
                  onClick={() => {
                    setCurrentView?.(item.id);
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full px-3.5 py-2.5 rounded-xl text-xs font-bold flex items-center justify-between transition-colors ${
                    isActive
                      ? 'bg-blue-50 text-blue-700 border border-blue-200/80'
                      : 'text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <span className="flex items-center space-x-2">
                    <Icon className={`w-4 h-4 ${item.color}`} />
                    <span>{item.label}</span>
                  </span>
                  {item.badge !== null && item.badge !== undefined && (
                    <span className="px-2 py-0.5 rounded-full bg-blue-600 text-white text-[0.7rem] font-bold">
                      {item.badge}
                    </span>
                  )}
                </Link>
              );
            })}
          </nav>

          {currentUser ? (
            <div className="pt-2 border-t border-slate-200/80 space-y-2">
              <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-50 border border-slate-200/70">
                <div className="flex items-center space-x-2 min-w-0">
                  <div className="w-7 h-7 rounded-full bg-gradient-to-r from-blue-600 to-indigo-600 text-white flex items-center justify-center text-xs font-bold shrink-0">
                    {currentUser.full_name.charAt(0)}
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-900 truncate">{currentUser.full_name}</p>
                    <div className="flex flex-wrap items-center gap-1 mt-0.5">
                      <span className="text-[0.65rem] px-1.5 py-0.2 rounded-full bg-blue-100 text-blue-800 font-bold uppercase">
                        {roleLabel(currentUser.role, activeLang)}
                      </span>
                      {currentUser.requested_role && (
                        <span className="text-[0.65rem] px-1.5 py-0.2 rounded-full bg-amber-100 text-amber-800 font-bold uppercase">
                          {t(`${currentUser.requested_role} pending`, `${roleLabel(currentUser.requested_role, 'km')} កំពុងរង់ចាំ`)}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                {currentUser.role === 'admin' && (
                  <Link
                    href="/admin"
                    onClick={() => setMobileMenuOpen(false)}
                    className="px-3 py-2 rounded-xl text-xs font-bold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200/80 flex items-center justify-center space-x-1"
                  >
                    <span>Admin</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                )}
                {currentUser.role === 'staff' && (
                  <Link
                    href="/staff"
                    onClick={() => setMobileMenuOpen(false)}
                    className="px-3 py-2 rounded-xl text-xs font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200/80 flex items-center justify-center space-x-1"
                  >
                    <span>Staff</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                )}
                {currentUser.role === 'teacher' && (
                  <Link
                    href="/teacher"
                    onClick={() => setMobileMenuOpen(false)}
                    className="px-3 py-2 rounded-xl text-xs font-bold text-purple-700 bg-purple-50 hover:bg-purple-100 border border-purple-200/80 flex items-center justify-center space-x-1"
                  >
                    <span>Teacher</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                )}
                {(currentUser.role === 'student' || currentUser.role === 'public') && (
                  <Link
                    href="/profile"
                    onClick={() => setMobileMenuOpen(false)}
                    className="px-3 py-2 rounded-xl text-xs font-bold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200/80 flex items-center justify-center space-x-1"
                  >
                    <span>Profile</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                )}

                <button
                  type="button"
                  onClick={() => {
                    handleLogout();
                    setMobileMenuOpen(false);
                  }}
                  className="px-3 py-2 rounded-xl text-xs font-bold text-rose-600 bg-slate-100 hover:bg-rose-50 border border-slate-200/80 flex items-center justify-center space-x-1.5"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>{t('Sign Out', 'ចាកចេញ')}</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="pt-2 border-t border-slate-200/80">
              <Link
                href="/login"
                onClick={() => setMobileMenuOpen(false)}
                className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 text-white text-xs font-bold flex items-center justify-center space-x-2"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>{activeLang === 'km' ? 'ចូលគណនី' : 'Sign In'}</span>
              </Link>
            </div>
          )}
        </div>
      )}
    </header>
  );
};
