'use client';

import React, { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { User, UserRole, LocationType, Language } from '@/types';
import { getStoredUser, logoutUser } from '@/services/api';
import { useLanguage, roleLabel } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import { buttonClasses } from '@/components/ui';
import { LogOut, Menu, Plus, X } from 'lucide-react';

interface NavbarProps {
  /** Number shown on "My applications" (saved + tracked). */
  bookmarkCount?: number;
  // Older pages still pass these; the navbar no longer needs them.
  currentView?: 'opportunities' | 'tracker' | 'curation';
  setCurrentView?: (view: 'opportunities' | 'tracker' | 'curation') => void;
  activeRole?: UserRole;
  setActiveRole?: (role: UserRole) => void;
  locationScope?: LocationType | 'all';
  setLocationScope?: (scope: LocationType | 'all') => void;
  language?: Language;
  setLanguage?: (lang: Language) => void;
}

type NavItem = { href: string; en: string; km: string; badge?: number; match?: (path: string, search: string) => boolean };

/** What each role sees. One list for desktop and mobile, so they can never disagree. */
export function navItemsFor(user: User | null, bookmarkCount = 0): NavItem[] {
  const explore: NavItem = { href: '/opportunities', en: 'Explore', km: 'ស្វែងរក' };
  const curated: NavItem = { href: '/curated', en: 'Curated lists', km: 'បញ្ជីណែនាំ' };
  switch (user?.role) {
    case 'teacher':
      return [explore, { href: '/teacher', en: 'My postings', km: 'ការបង្ហោះរបស់ខ្ញុំ' }, curated];
    case 'staff':
      return [
        explore,
        { href: '/staff', en: 'My postings', km: 'ការបង្ហោះរបស់ខ្ញុំ', match: (p, s) => p === '/staff' && !s.includes('tab=analytics') },
        { href: '/staff?tab=analytics', en: 'Analytics', km: 'ការវិភាគ', match: (p, s) => p === '/staff' && s.includes('tab=analytics') },
      ];
    case 'admin':
      return [explore, { href: '/admin', en: 'Admin console', km: 'ផ្ទាំងអ្នកគ្រប់គ្រង' }, curated];
    case 'student':
    case 'public':
      return [explore, { href: '/applications', en: 'My applications', km: 'ពាក្យសុំរបស់ខ្ញុំ', badge: bookmarkCount || undefined }, curated];
    default:
      return [explore, curated];
  }
}

/** Where "+ Post opportunity" goes for roles that publish. */
function postHrefFor(role: UserRole | undefined): string | null {
  if (role === 'teacher') return '/teacher?new=1';
  if (role === 'staff') return '/staff?new=1';
  return null;
}

export const Navbar: React.FC<NavbarProps> = ({ bookmarkCount = 0 }) => {
  const pathname = usePathname() ?? '/';
  const router = useRouter();
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [search, setSearch] = useState('');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const { language, toggleLanguage, t } = useLanguage();

  useEffect(() => {
    setCurrentUser(getStoredUser());
  }, [pathname]);

  const handleLogout = () => {
    logoutUser();
    setCurrentUser(null);
    setMobileMenuOpen(false);
    router.push('/');
    router.refresh();
  };

  const items = navItemsFor(currentUser, bookmarkCount);
  const isActive = (item: NavItem) =>
    item.match ? item.match(pathname, search) : pathname === item.href || pathname.startsWith(`${item.href}/`);
  const postHref = postHrefFor(currentUser?.role);
  // On the workspace itself the page header already has this button.
  const showPost = !!postHref && pathname !== postHref.split('?')[0];
  const label = (item: NavItem) => (language === 'km' ? item.km : item.en);

  return (
    <header className="sticky top-0 z-40 bg-surface/95 backdrop-blur border-b border-line">
      <Suspense fallback={null}>
        <SearchSync onChange={setSearch} />
      </Suspense>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center h-16 gap-6">
          {/* Wordmark */}
          <Link
            href={currentUser ? '/opportunities' : '/'}
            className="flex items-center gap-2 shrink-0"
            onClick={() => setMobileMenuOpen(false)}
          >
            <span aria-hidden className="relative w-8 h-8 rounded-lg bg-primary-600 flex items-center justify-center">
              <span className="w-3 h-4 rounded-sm bg-accent-500" />
            </span>
            <span className="font-display font-bold text-lg text-ink tracking-tight">OpportunityHub</span>
          </Link>

          {/* Desktop navigation */}
          <nav aria-label={t('Main', 'ម៉ឺនុយមេ')} className="hidden md:flex items-center gap-1 h-full">
            {items.map(item => (
              <Link
                key={item.href}
                href={item.href}
                aria-current={isActive(item) ? 'page' : undefined}
                className={cn(
                  'relative h-full inline-flex items-center gap-1.5 px-3 text-sm font-medium transition-colors',
                  isActive(item) ? 'text-ink' : 'text-muted hover:text-ink'
                )}
              >
                {label(item)}
                {item.badge !== undefined && (
                  <span className="min-w-[1.25rem] h-5 px-1 rounded-md bg-accent-500 text-ink text-xs font-semibold tabular-nums inline-flex items-center justify-center">
                    {item.badge}
                  </span>
                )}
                {isActive(item) && <span aria-hidden className="absolute left-3 right-3 bottom-0 h-0.5 bg-primary-600 rounded-full" />}
              </Link>
            ))}
          </nav>

          {/* Right side */}
          <div className="ml-auto flex items-center gap-2">
            <button
              type="button"
              onClick={toggleLanguage}
              title={t('Switch to Khmer', 'ប្តូរទៅភាសាអង់គ្លេស')}
              aria-label={t('Switch to Khmer', 'ប្តូរទៅភាសាអង់គ្លេស')}
              className="h-9 px-2.5 rounded-lg text-sm font-medium text-neutral-700 hover:bg-neutral-100"
            >
              {language === 'en' ? 'ខ្មែរ' : 'EN'}
            </button>

            {showPost && postHref && (
              <Link href={postHref} className={buttonClasses('primary', 'sm', 'hidden sm:inline-flex')}>
                <Plus className="w-4 h-4" aria-hidden />
                {t('Post opportunity', 'ប្រកាសឱកាស')}
              </Link>
            )}

            {currentUser ? (
              <div className="hidden md:flex items-center gap-1 pl-2 ml-1 border-l border-line">
                <Link
                  href="/profile"
                  className="flex items-center gap-2 h-9 pl-1 pr-2 rounded-lg hover:bg-neutral-100"
                  title={t('Your profile', 'ប្រវត្តិរូបរបស់អ្នក')}
                >
                  <span className="w-7 h-7 rounded-md bg-neutral-100 text-ink text-sm font-semibold flex items-center justify-center">
                    {currentUser.full_name.charAt(0)}
                  </span>
                  <span className="text-left leading-tight">
                    <span className="block text-sm font-medium text-ink max-w-[9rem] truncate">{currentUser.full_name}</span>
                    <span className="block text-xs text-muted">
                      {roleLabel(currentUser.role, language)}
                      {currentUser.requested_role &&
                        t(` · ${roleLabel(currentUser.requested_role, 'en')} pending`, ` · ${roleLabel(currentUser.requested_role, 'km')} កំពុងរង់ចាំ`)}
                    </span>
                  </span>
                </Link>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="p-2 rounded-lg text-muted hover:text-danger-700 hover:bg-danger-50"
                  title={t('Sign Out', 'ចាកចេញ')}
                  aria-label={t('Sign Out', 'ចាកចេញ')}
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <div className="hidden md:flex items-center gap-2">
                <Link href="/login" className={buttonClasses('ghost', 'sm')}>
                  {t('Sign in', 'ចូលគណនី')}
                </Link>
                <Link href="/login?mode=register&role=student" className={buttonClasses('primary', 'sm')}>
                  {t('Create account', 'បង្កើតគណនី')}
                </Link>
              </div>
            )}

            <button
              type="button"
              onClick={() => setMobileMenuOpen(open => !open)}
              aria-label={t('Toggle navigation menu', 'បើក ឬបិទម៉ឺនុយ')}
              aria-expanded={mobileMenuOpen}
              className="md:hidden p-2 rounded-lg text-neutral-700 hover:bg-neutral-100"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile drawer */}
      {mobileMenuOpen && (
        <div className="md:hidden border-t border-line bg-surface px-4 py-3 space-y-3">
          <nav aria-label={t('Main', 'ម៉ឺនុយមេ')} className="space-y-1">
            {items.map(item => (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileMenuOpen(false)}
                aria-current={isActive(item) ? 'page' : undefined}
                className={cn(
                  'flex items-center justify-between h-11 px-3 rounded-lg text-sm font-medium',
                  isActive(item) ? 'bg-primary-50 text-primary-800' : 'text-ink hover:bg-neutral-100'
                )}
              >
                <span>{label(item)}</span>
                {item.badge !== undefined && (
                  <span className="min-w-[1.25rem] h-5 px-1 rounded-md bg-accent-500 text-ink text-xs font-semibold inline-flex items-center justify-center">
                    {item.badge}
                  </span>
                )}
              </Link>
            ))}
            {postHref && (
              <Link
                href={postHref}
                onClick={() => setMobileMenuOpen(false)}
                className={buttonClasses('primary', 'md', 'w-full mt-2')}
              >
                <Plus className="w-4 h-4" aria-hidden />
                {t('Post opportunity', 'ប្រកាសឱកាស')}
              </Link>
            )}
          </nav>

          {currentUser ? (
            <div className="pt-3 border-t border-line flex items-center gap-3">
              <Link href="/profile" onClick={() => setMobileMenuOpen(false)} className="flex items-center gap-3 min-w-0 flex-1">
                <span className="w-9 h-9 rounded-md bg-neutral-100 text-ink font-semibold flex items-center justify-center shrink-0">
                  {currentUser.full_name.charAt(0)}
                </span>
                <span className="min-w-0">
                  <span className="block text-sm font-medium text-ink truncate">{currentUser.full_name}</span>
                  <span className="block text-xs text-muted">
                    {roleLabel(currentUser.role, language)}
                    {currentUser.requested_role &&
                      t(` · ${roleLabel(currentUser.requested_role, 'en')} pending`, ` · ${roleLabel(currentUser.requested_role, 'km')} កំពុងរង់ចាំ`)}
                  </span>
                </span>
              </Link>
              <button type="button" onClick={handleLogout} className={buttonClasses('secondary', 'sm')}>
                <LogOut className="w-4 h-4" aria-hidden />
                {t('Sign Out', 'ចាកចេញ')}
              </button>
            </div>
          ) : (
            <div className="pt-3 border-t border-line grid grid-cols-2 gap-2">
              <Link href="/login" onClick={() => setMobileMenuOpen(false)} className={buttonClasses('secondary', 'md')}>
                {t('Sign in', 'ចូលគណនី')}
              </Link>
              <Link
                href="/login?mode=register&role=student"
                onClick={() => setMobileMenuOpen(false)}
                className={buttonClasses('primary', 'md')}
              >
                {t('Create account', 'បង្កើតគណនី')}
              </Link>
            </div>
          )}
        </div>
      )}
    </header>
  );
};

/** Keeps the active nav item right when only the query changes (e.g. /staff → /staff?tab=analytics). */
function SearchSync({ onChange }: { onChange: (search: string) => void }) {
  const params = useSearchParams();
  const search = params?.toString() ?? '';
  useEffect(() => {
    onChange(search ? `?${search}` : '');
  }, [search, onChange]);
  return null;
}
