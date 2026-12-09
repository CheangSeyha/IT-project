'use client';

import React, { useState, useEffect, Suspense } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import { toast } from 'sonner';
import {
  Globe,
  Mail,
  Lock,
  User as UserIcon,
  Eye,
  EyeOff,
  ArrowRight,
  ArrowLeft,
  ShieldCheck,
  GraduationCap,
  Briefcase,
  Languages,
  CheckCircle2,
  Layers,
  Radar,
  Kanban,
  Building2,
  Check,
  AlertCircle,
} from 'lucide-react';
import { loginUser, registerUser, getStoredLanguage, saveStoredLanguage, getStoredUser } from '@/services/api';
import { Language, UserRole } from '@/types';
import { useLanguage } from '@/lib/i18n';

function getRoleDestination(role: UserRole): string {
  switch (role) {
    case 'admin':
      return '/admin';
    case 'staff':
      return '/staff';
    case 'teacher':
      return '/teacher';
    default:
      return '/';
  }
}

function safeNextPath(path: string | null): string | null {
  if (!path || !path.startsWith('/') || path.startsWith('//')) return null;
  return path;
}

function LoginContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  // Where to go after signing in, e.g. /login?next=/staff from a guarded page.
  const nextPath = safeNextPath(searchParams.get('redirect') || searchParams.get('next'));
  const [authMode, setAuthMode] = useState<'signin' | 'register'>('signin');
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [language, setLanguage] = useState<Language>('en');
  const [formError, setFormError] = useState<string | null>(null);

  // Sign In Form State
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(true);

  // Register Form State
  const [registerData, setRegisterData] = useState({
    fullName: '',
    email: '',
    password: '',
    role: 'student' as 'student' | 'teacher' | 'staff' | 'public',
    fieldOfStudy: '',
    educationLevel: 'Undergraduate',
  });

  useEffect(() => {
    const saved = getStoredLanguage();
    setLanguage(saved);
    if (typeof document !== 'undefined') {
      document.documentElement.lang = saved;
    }

    const existing = getStoredUser();
    if (existing) {
      // Allow switching account if explicitly requested, otherwise prefill info subtly
    }

    const mode = searchParams.get('mode');
    if (mode === 'register') {
      setAuthMode('register');
    }
    const roleParam = searchParams.get('role');
    if (roleParam && ['student', 'teacher', 'staff', 'public'].includes(roleParam)) {
      setRegisterData((prev) => ({
        ...prev,
        role: roleParam as 'student' | 'teacher' | 'staff' | 'public',
      }));
    }
  }, [searchParams]);

  const toggleLanguage = () => {
    const next = language === 'en' ? 'km' : 'en';
    setLanguage(next);
    saveStoredLanguage(next);
    if (typeof document !== 'undefined') {
      document.documentElement.lang = next;
    }
  };

  const handleModeSwitch = (mode: 'signin' | 'register') => {
    setFormError(null);
    setAuthMode(mode);
  };

  const handleSignInSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      const msg =
        language === 'km'
          ? 'សូមបញ្ចូលអាសយដ្ឋានអ៊ីមែល និងពាក្យសម្ងាត់'
          : 'Please enter both your email address and password.';
      setFormError(msg);
      return;
    }

    setLoading(true);
    try {
      const res = await loginUser(trimmedEmail, password);
      toast.success(
        language === 'km'
          ? `សូមស្វាគមន៍មកវិញ, ${res.user.full_name}!`
          : `Welcome back, ${res.user.full_name}`,
        {
          description:
            language === 'km'
              ? `បានចូលប្រើដោយតួនាទី ${res.user.role.toUpperCase()}`
              : `Signed in as ${res.user.role.toUpperCase()}`,
        }
      );
      const nextUrl = nextPath || getRoleDestination(res.user.role);
      // Not verified yet: finish the email check first, then go on.
      router.push(
        res.user.email_verified === false
          ? `/verify-email?next=${encodeURIComponent(nextUrl)}`
          : nextUrl
      );
    } catch {
      const message = language === 'km'
        ? 'អ៊ីមែល ឬពាក្យសម្ងាត់មិនត្រឹមត្រូវទេ'
        : 'Invalid email or password';
      setFormError(message);
    } finally {
      setLoading(false);
    }
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const trimmedName = registerData.fullName.trim();
    const trimmedEmail = registerData.email.trim();

    if (!trimmedName || !trimmedEmail || !registerData.password) {
      setFormError(
        language === 'km'
          ? 'សូមបំពេញព័ត៌មានចាំបាច់ទាំងអស់'
          : 'Please complete all required fields.'
      );
      return;
    }

    if (registerData.password.length < 6) {
      setFormError(
        language === 'km'
          ? 'ពាក្យសម្ងាត់ត្រូវមានយ៉ាងតិច ៦ តួអក្សរ'
          : 'Password must be at least 6 characters long.'
      );
      return;
    }

    setLoading(true);
    try {
      const newUser = await registerUser({
        full_name: trimmedName,
        email: trimmedEmail,
        password: registerData.password,
        role: registerData.role,
        field_of_study: registerData.fieldOfStudy.trim() || undefined,
        education_level: registerData.educationLevel,
      });
      await loginUser(trimmedEmail, registerData.password);
      const pendingRole = newUser.requested_role;
      toast.success(
        language === 'km'
          ? `បានបង្កើតគណនីសម្រាប់ ${newUser.full_name}!`
          : `Account created for ${newUser.full_name}`,
        {
          description: pendingRole
            ? language === 'km'
              ? 'សំណើរបស់អ្នកកំពុងរង់ចាំការអនុម័តពីអ្នកគ្រប់គ្រង។ ពេលនេះ អ្នកអាចប្រើគណនីជាសិស្សបាន។'
              : `Your ${pendingRole} access is waiting for admin approval. Until then you have student access.`
            : language === 'km'
            ? 'សូមពិនិត្យអ៊ីមែលរបស់អ្នក ដើម្បីយកលេខកូដបញ្ជាក់។'
            : 'Check your email for a 6-digit code to verify your account.',
          duration: pendingRole ? 8000 : undefined,
        }
      );
      const nextUrl = nextPath || getRoleDestination(newUser.role);
      router.push(
        `/verify-email?next=${encodeURIComponent(nextUrl)}${newUser.verification_sent ? '' : '&sent=0'}`
      );
    } catch (err) {
      const message =
        err instanceof Error && err.message
          ? err.message
          : language === 'km'
          ? 'ការចុះឈ្មោះមិនបានសម្រេច។ សូមព្យាយាមម្តងទៀត។'
          : 'Registration failed. Please check your details and try again.';
      setFormError(message);
      toast.error(message);
    } finally {
      setLoading(false);
    }
  };

  const passwordStrength = (() => {
    const pw = registerData.password;
    if (!pw) return { score: 0, label: '', color: 'bg-slate-200' };
    let score = 0;
    if (pw.length >= 6) score += 1;
    if (pw.length >= 10) score += 1;
    if (/[A-Z]/.test(pw) && /[0-9]/.test(pw)) score += 1;
    if (/[^A-Za-z0-9]/.test(pw)) score += 1;
    if (score <= 1) return { score: 1, label: language === 'km' ? 'ខ្សោយ' : 'Weak', color: 'bg-rose-500' };
    if (score === 2) return { score: 2, label: language === 'km' ? 'មធ្យម' : 'Fair', color: 'bg-amber-500' };
    if (score === 3) return { score: 3, label: language === 'km' ? 'ល្អ' : 'Good', color: 'bg-blue-500' };
    return { score: 4, label: language === 'km' ? 'រឹងមាំ' : 'Strong', color: 'bg-emerald-500' };
  })();

  const rolesConfig = [
    {
      id: 'student' as const,
      icon: GraduationCap,
      labelEn: 'Student',
      labelKm: 'សិស្ស / និស្សិត',
      descEn: 'Apply & track opportunities',
      descKm: 'ដាក់ពាក្យ & តាមដានឱកាស',
      color: 'text-blue-600',
      bgColor: 'bg-blue-50',
    },
    {
      id: 'teacher' as const,
      icon: Briefcase,
      labelEn: 'Teacher / Faculty',
      labelKm: 'សាស្ត្រាចារ្យ / គ្រូ',
      descEn: 'Curate & post school work',
      descKm: 'បង្កើតកាត & កិច្ចការសាលា',
      color: 'text-purple-600',
      bgColor: 'bg-purple-50',
    },
    {
      id: 'staff' as const,
      icon: ShieldCheck,
      labelEn: 'Career Staff',
      labelKm: 'មន្ត្រីការងារ',
      descEn: 'Publish verified listings',
      descKm: 'ផ្សព្វផ្សាយឱកាសផ្លូវការ',
      color: 'text-emerald-600',
      bgColor: 'bg-emerald-50',
    },
    {
      id: 'public' as const,
      icon: Globe,
      labelEn: 'Public Applicant',
      labelKm: 'បេក្ខជនទូទៅ',
      descEn: 'General career seeker',
      descKm: 'ស្វែងរកការងារទូទៅ',
      color: 'text-indigo-600',
      bgColor: 'bg-indigo-50',
    },
  ];

  return (
    <div
      lang={language}
      className={`min-h-screen bg-slate-50 flex flex-col justify-between text-slate-900 selection:bg-blue-100 selection:text-blue-900 ${
        language === 'km' ? 'font-khmer leading-relaxed' : 'font-sans'
      }`}
    >
      {/* Top Minimal Header */}
      <header className="sticky top-0 z-40 bg-white/85 backdrop-blur-xl border-b border-slate-200/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-2">
          <Link href="/" className="flex items-center space-x-2 sm:space-x-2.5 group select-none min-w-0">
            <div className="w-9 h-9 rounded-xl bg-blue-600 flex items-center justify-center text-white shrink-0 shadow-md group-hover:scale-105 transition-transform">
              <Globe className="w-4 h-4" />
            </div>
            <div className="flex items-center space-x-1.5 min-w-0">
              <span className="font-extrabold text-sm sm:text-base tracking-tight text-slate-900 group-hover:text-blue-600 transition-colors truncate">
                OpportunityHub
              </span>
              <span className="hidden sm:inline-flex text-[0.7rem] font-bold px-1.5 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200/80">
                KH
              </span>
            </div>
          </Link>

          <div className="flex items-center space-x-2 sm:space-x-2.5 shrink-0">
            <button
              type="button"
              onClick={toggleLanguage}
              className="px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold transition-colors inline-flex items-center space-x-1.5 border border-slate-200/60"
            >
              <Languages className="w-3.5 h-3.5 text-slate-500" />
              <span>{language === 'en' ? 'ខ្មែរ' : 'EN'}</span>
            </button>

            <Link
              href="/"
              className="inline-flex items-center space-x-1.5 text-xs font-bold text-slate-700 hover:text-slate-950 bg-white hover:bg-slate-50 border border-slate-200/80 px-2.5 sm:px-3.5 py-1.5 rounded-xl transition-all shadow-2xs whitespace-nowrap"
            >
              <ArrowLeft className="w-3.5 h-3.5 text-slate-500" />
              <span>{language === 'km' ? 'ត្រឡប់ទៅកាតាឡុក' : 'Explore Catalog'}</span>
            </Link>
          </div>
        </div>
      </header>

      {/* Main Authentication Container */}
      <main className="flex-1 flex items-center justify-center p-4 sm:p-6 lg:p-10">
        <div className="w-full max-w-5xl mx-auto rounded-3xl bg-white border border-slate-200/90 shadow-xl shadow-slate-200/50 overflow-hidden grid grid-cols-1 lg:grid-cols-12">
          {/* Left Showcase Panel */}
          <div className="hidden lg:flex lg:col-span-5 bg-slate-950 text-white p-8 lg:p-10 flex-col justify-between relative overflow-hidden">

            <div className="relative z-10 space-y-6">
              <div className="inline-flex items-center space-x-2 px-3 py-1 rounded-full bg-white/10 backdrop-blur-md border border-white/15 text-[11px] font-semibold text-blue-200">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                <span>{language === 'km' ? 'ប្រព័ន្ធផ្ដល់ឱកាសរួមកម្ពុជា' : 'Centralized Opportunity Gateway'}</span>
              </div>

              <div className="space-y-2.5">
                <h2 className="text-2xl font-black text-white tracking-tight leading-snug">
                  {language === 'km'
                    ? 'ការងារ កម្មសិក្សា និងអាហារូបករណ៍ក្នុងកន្លែងតែមួយ'
                    : 'One Gateway for Careers, Internships & Scholarships'}
                </h2>
                <p className="text-xs text-slate-300 font-medium leading-relaxed">
                  {language === 'km'
                    ? 'ចូលប្រើប្រាស់ទិន្នន័យឱកាសដែលបានផ្ទៀងផ្ទាត់ពីវេទិកាការងារ សាកលវិទ្យាល័យ និងស្ថានទូតអន្តរជាតិ។'
                    : 'Sign in with your verified account to apply for positions, curate student cohorts, or manage centralized opportunity pipelines.'}
                </p>
              </div>

              <div className="space-y-3.5 pt-2">
                {[
                  {
                    icon: Radar,
                    titleEn: 'Centralized Multi-Source Aggregation',
                    titleKm: 'ប្រមូលផ្តុំប្រភពព័ត៌មានចម្រុះ',
                    descEn: 'Social channels, job portals, embassies, and universities.',
                    descKm: 'បណ្តាញសង្គម គេហទំព័រការងារ ស្ថានទូត និងសាកលវិទ្យាល័យ។',
                  },
                  {
                    icon: Layers,
                    titleEn: 'Category & Scope Filtering',
                    titleKm: 'តម្រងប្រភេទ និងវិសាលភាពច្បាស់លាស់',
                    descEn: 'Internships, scholarships, careers, upskilling & research.',
                    descKm: 'កម្មសិក្សា អាហារូបករណ៍ ការងារ វគ្គបណ្តុះបណ្តាល និងស្រាវជ្រាវ។',
                  },
                  {
                    icon: Kanban,
                    titleEn: 'Role-Specific Workspaces',
                    titleKm: 'ផ្ទាំងការងារតាមតួនាទីនីមួយៗ',
                    descEn: 'Tailored tools for students, faculty, career staff, and admins.',
                    descKm: 'ឧបករណ៍ជាក់លាក់សម្រាប់សិស្ស គ្រូ បុគ្គលិក និងអ្នកគ្រប់គ្រង។',
                  },
                ].map((item, idx) => {
                  const Icon = item.icon;
                  return (
                    <div key={idx} className="flex items-start space-x-3 text-xs">
                      <div className="w-8 h-8 rounded-xl bg-white/10 border border-white/15 flex items-center justify-center text-blue-300 shrink-0 mt-0.5">
                        <Icon className="w-4 h-4" />
                      </div>
                      <div>
                        <p className="font-bold text-white text-xs">
                          {language === 'km' ? item.titleKm : item.titleEn}
                        </p>
                        <p className="text-[11px] text-slate-400 font-medium leading-relaxed">
                          {language === 'km' ? item.descKm : item.descEn}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="relative z-10 pt-6 border-t border-white/10 space-y-2">
              <div className="flex items-center space-x-2 text-[11px] text-slate-300 font-medium">
                <Building2 className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>CADT • RUPP • ITC • MoEYS Partner Ecosystem</span>
              </div>
              <p className="text-[11px] text-slate-400">
                {language === 'km'
                  ? 'ប្រព័ន្ធផ្ទៀងផ្ទាត់សុវត្ថិភាព JWT & Bcrypt'
                  : 'Protected with JWT Bearer Auth & Bcrypt Hashing'}
              </p>
            </div>
          </div>

          {/* Right Form Panel */}
          <div className="col-span-1 lg:col-span-7 p-5 sm:p-8 lg:p-10 flex flex-col justify-between">
            <div>
              {/* Mode Switcher */}
              <div className="grid grid-cols-2 p-1 bg-slate-100 rounded-2xl border border-slate-200/80 mb-6">
                <button
                  type="button"
                  onClick={() => handleModeSwitch('signin')}
                  className={`relative py-2.5 text-xs font-bold rounded-xl transition-colors flex items-center justify-center space-x-2 ${
                    authMode === 'signin' ? 'text-white' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {authMode === 'signin' && (
                    <motion.div
                      layoutId="auth-tab-pill"
                      className="absolute inset-0 bg-slate-900 rounded-xl z-0 shadow-xs"
                      transition={{ type: 'spring', stiffness: 450, damping: 35 }}
                    />
                  )}
                  <span className="relative z-10 flex items-center space-x-1.5">
                    <Lock className="w-3.5 h-3.5" />
                    <span>{language === 'km' ? 'ចូលគណនី' : 'Sign In'}</span>
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => handleModeSwitch('register')}
                  className={`relative py-2.5 text-xs font-bold rounded-xl transition-colors flex items-center justify-center space-x-2 ${
                    authMode === 'register' ? 'text-white' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {authMode === 'register' && (
                    <motion.div
                      layoutId="auth-tab-pill"
                      className="absolute inset-0 bg-slate-900 rounded-xl z-0 shadow-xs"
                      transition={{ type: 'spring', stiffness: 450, damping: 35 }}
                    />
                  )}
                  <span className="relative z-10 flex items-center space-x-1.5">
                    <UserIcon className="w-3.5 h-3.5" />
                    <span>{language === 'km' ? 'បង្កើតគណនី' : 'Create Account'}</span>
                  </span>
                </button>
              </div>

              {/* Heading */}
              <div className="mb-5">
                <h1 className="text-xl sm:text-2xl font-black text-slate-950 tracking-tight">
                  {authMode === 'signin'
                    ? language === 'km'
                      ? 'ចូលប្រើប្រាស់ OpportunityHub'
                      : 'Sign in to your account'
                    : language === 'km'
                    ? 'បង្កើតគណនីថ្មី'
                    : 'Create your account'}
                </h1>
                <p className="text-xs text-slate-500 mt-1">
                  {authMode === 'signin'
                    ? language === 'km'
                      ? 'បញ្ចូលអ៊ីមែល និងពាក្យសម្ងាត់របស់អ្នកដើម្បីចូលប្រើប្រាស់។'
                      : 'Enter your registered email and password to access your workspace.'
                    : language === 'km'
                    ? 'ជ្រើសរើសតួនាទី និងបំពេញព័ត៌មានប្រវត្តិរូបរបស់អ្នក។'
                    : 'Choose your role and complete your profile to get started.'}
                </p>
              </div>

              {/* Inline Error Alert */}
              {formError && (
                <div className="mb-4 p-3 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold flex items-start space-x-2">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <span>{formError}</span>
                </div>
              )}

              {/* Forms */}
              <AnimatePresence mode="wait">
                {authMode === 'signin' ? (
                  <motion.form
                    key="signin-form"
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    transition={{ duration: 0.15 }}
                    onSubmit={handleSignInSubmit}
                    className="space-y-4"
                  >
                    <div>
                      <label htmlFor="signin-email" className="block text-xs font-bold text-slate-700 mb-1.5">
                        {language === 'km' ? 'អាសយដ្ឋានអ៊ីមែល' : 'Email Address'}
                      </label>
                      <div className="relative flex items-center">
                        <div className="w-8 h-8 rounded-lg bg-slate-100 text-slate-500 flex items-center justify-center absolute left-2 pointer-events-none">
                          <Mail className="w-4 h-4" />
                        </div>
                        <input
                          id="signin-email"
                          type="email"
                          autoComplete="email"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="name@institution.edu.kh"
                          className="w-full bg-slate-50 border border-slate-200/90 rounded-2xl pl-12 pr-4 py-2.5 text-xs font-semibold text-slate-900 placeholder-slate-400 focus:outline-none focus:bg-white focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 transition-all"
                          required
                        />
                      </div>
                    </div>

                    <div>
                      <label htmlFor="signin-password" className="block text-xs font-bold text-slate-700 mb-1.5">
                        {language === 'km' ? 'ពាក្យសម្ងាត់' : 'Password'}
                      </label>
                      <div className="relative flex items-center">
                        <div className="w-8 h-8 rounded-lg bg-slate-100 text-slate-500 flex items-center justify-center absolute left-2 pointer-events-none">
                          <Lock className="w-4 h-4" />
                        </div>
                        <input
                          id="signin-password"
                          type={showPassword ? 'text' : 'password'}
                          autoComplete="current-password"
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="••••••••"
                          className="w-full bg-slate-50 border border-slate-200/90 rounded-2xl pl-12 pr-10 py-2.5 text-xs font-semibold text-slate-900 placeholder-slate-400 focus:outline-none focus:bg-white focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 transition-all"
                          required
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword(!showPassword)}
                          className="absolute right-3 text-slate-400 hover:text-slate-600 transition-colors"
                          aria-label={showPassword ? 'Hide password' : 'Show password'}
                        >
                          {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 pt-1">
                      <label className="flex items-center space-x-2 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={rememberMe}
                          onChange={(e) => setRememberMe(e.target.checked)}
                          className="w-3.5 h-3.5 rounded border-slate-300 text-blue-600 focus:ring-0"
                        />
                        <span className="font-medium">
                          {language === 'km' ? 'រក្សាការចូលប្រើប្រាស់' : 'Keep me signed in'}
                        </span>
                      </label>
                      <button
                        type="button"
                        onClick={() => handleModeSwitch('register')}
                        className="text-blue-600 hover:text-blue-800 font-bold transition-colors"
                      >
                        {language === 'km' ? 'មិនទាន់មានគណនី?' : 'Need an account? Register'}
                      </button>
                    </div>

                    <button
                      type="submit"
                      disabled={loading}
                      className="w-full py-3 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-2xl shadow-md hover:shadow-lg active:scale-[0.99] transition-all flex items-center justify-center space-x-2 disabled:opacity-50"
                    >
                      <span>
                        {loading
                          ? language === 'km'
                            ? 'កំពុងផ្ទៀងផ្ទាត់...'
                            : 'Signing in...'
                          : language === 'km'
                          ? 'ចូលគណនី'
                          : 'Sign In'}
                      </span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </motion.form>
                ) : (
                  <motion.form
                    key="register-form"
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    transition={{ duration: 0.15 }}
                    onSubmit={handleRegisterSubmit}
                    className="space-y-4"
                  >
                    {/* Role Selector */}
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-2">
                        {language === 'km' ? 'ជ្រើសរើសតួនាទី *' : 'Account Role *'}
                      </label>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {rolesConfig.map((r) => {
                          const Icon = r.icon;
                          const isSelected = registerData.role === r.id;
                          return (
                            <button
                              key={r.id}
                              type="button"
                              onClick={() => setRegisterData((prev) => ({ ...prev, role: r.id }))}
                              className={`p-2.5 rounded-2xl border text-left transition-all flex items-start space-x-2.5 ${
                                isSelected
                                  ? 'bg-blue-50/70 border-blue-500 ring-2 ring-blue-500/10'
                                  : 'bg-slate-50/60 border-slate-200/90 hover:bg-slate-100/60'
                              }`}
                            >
                              <div
                                className={`w-7 h-7 rounded-xl ${r.bgColor} ${r.color} flex items-center justify-center shrink-0 mt-0.5`}
                              >
                                <Icon className="w-4 h-4" />
                              </div>
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center justify-between">
                                  <p className="text-xs font-black text-slate-900 leading-tight">
                                    {language === 'km' ? r.labelKm : r.labelEn}
                                  </p>
                                  {isSelected && <Check className="w-3.5 h-3.5 text-blue-600 shrink-0" />}
                                </div>
                                <p className="text-[0.7rem] text-slate-500 font-medium truncate mt-0.5">
                                  {language === 'km' ? r.descKm : r.descEn}
                                </p>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                      {(registerData.role === 'teacher' || registerData.role === 'staff') && (
                        <p
                          role="note"
                          className="mt-2 px-3 py-2 rounded-xl bg-amber-50 border border-amber-200 text-[0.75rem] font-semibold text-amber-800 leading-relaxed"
                        >
                          {language === 'km'
                            ? 'គណនីគ្រូ និងបុគ្គលិក ត្រូវការការអនុម័តពីអ្នកគ្រប់គ្រង។ អ្នកនឹងប្រើគណនីជាសិស្ស រហូតដល់ពេលត្រូវបានអនុម័ត។'
                            : `${registerData.role === 'teacher' ? 'Teacher' : 'Staff'} accounts need admin approval before you can post verified listings. You'll have student access until then.`}
                        </p>
                      )}
                    </div>

                    {/* Full Name & Email */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label htmlFor="reg-name" className="block text-xs font-bold text-slate-700 mb-1.5">
                          {language === 'km' ? 'ឈ្មោះពេញ *' : 'Full Name *'}
                        </label>
                        <div className="relative flex items-center">
                          <div className="w-8 h-8 rounded-lg bg-slate-100 text-slate-500 flex items-center justify-center absolute left-2 pointer-events-none">
                            <UserIcon className="w-4 h-4" />
                          </div>
                          <input
                            id="reg-name"
                            type="text"
                            autoComplete="name"
                            value={registerData.fullName}
                            onChange={(e) =>
                              setRegisterData((prev) => ({ ...prev, fullName: e.target.value }))
                            }
                            placeholder={language === 'km' ? 'ឧ. Sothea Meng' : 'e.g. Sothea Meng'}
                            className="w-full bg-slate-50 border border-slate-200/90 rounded-2xl pl-12 pr-3 py-2 text-xs font-semibold text-slate-900 placeholder-slate-400 focus:outline-none focus:bg-white focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 transition-all"
                            required
                          />
                        </div>
                      </div>

                      <div>
                        <label htmlFor="reg-email" className="block text-xs font-bold text-slate-700 mb-1.5">
                          {language === 'km' ? 'អាសយដ្ឋានអ៊ីមែល *' : 'Email Address *'}
                        </label>
                        <div className="relative flex items-center">
                          <div className="w-8 h-8 rounded-lg bg-slate-100 text-slate-500 flex items-center justify-center absolute left-2 pointer-events-none">
                            <Mail className="w-4 h-4" />
                          </div>
                          <input
                            id="reg-email"
                            type="email"
                            autoComplete="email"
                            value={registerData.email}
                            onChange={(e) =>
                              setRegisterData((prev) => ({ ...prev, email: e.target.value }))
                            }
                            placeholder="name@institution.edu.kh"
                            className="w-full bg-slate-50 border border-slate-200/90 rounded-2xl pl-12 pr-3 py-2 text-xs font-semibold text-slate-900 placeholder-slate-400 focus:outline-none focus:bg-white focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 transition-all"
                            required
                          />
                        </div>
                      </div>
                    </div>

                    {/* Password + Strength Meter */}
                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <label htmlFor="reg-password" className="block text-xs font-bold text-slate-700">
                          {language === 'km' ? 'បង្កើតពាក្យសម្ងាត់ *' : 'Password *'}
                        </label>
                        {registerData.password && (
                          <span className="text-[10px] font-bold text-slate-500">
                            {passwordStrength.label}
                          </span>
                        )}
                      </div>
                      <div className="relative flex items-center">
                        <div className="w-8 h-8 rounded-lg bg-slate-100 text-slate-500 flex items-center justify-center absolute left-2 pointer-events-none">
                          <Lock className="w-4 h-4" />
                        </div>
                        <input
                          id="reg-password"
                          type={showPassword ? 'text' : 'password'}
                          autoComplete="new-password"
                          value={registerData.password}
                          onChange={(e) =>
                            setRegisterData((prev) => ({ ...prev, password: e.target.value }))
                          }
                          placeholder={language === 'km' ? 'យ៉ាងតិច ៦ តួអក្សរ' : 'Minimum 6 characters'}
                          className="w-full bg-slate-50 border border-slate-200/90 rounded-2xl pl-12 pr-10 py-2 text-xs font-semibold text-slate-900 placeholder-slate-400 focus:outline-none focus:bg-white focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 transition-all"
                          required
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword(!showPassword)}
                          className="absolute right-3 text-slate-400 hover:text-slate-600 transition-colors"
                          aria-label={showPassword ? 'Hide password' : 'Show password'}
                        >
                          {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                      {registerData.password && (
                        <div className="mt-1.5 grid grid-cols-4 gap-1">
                          {[1, 2, 3, 4].map((step) => (
                            <div
                              key={step}
                              className={`h-1 rounded-full transition-colors ${
                                passwordStrength.score >= step ? passwordStrength.color : 'bg-slate-200'
                              }`}
                            />
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Role-Specific Fields */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label htmlFor="reg-field" className="block text-xs font-bold text-slate-700 mb-1.5">
                          {registerData.role === 'student'
                            ? language === 'km'
                              ? 'ជំនាញសិក្សា'
                              : 'Field of Study'
                            : registerData.role === 'teacher'
                            ? language === 'km'
                              ? 'មហាវិទ្យាល័យ / ដេប៉ាតឺម៉ង់'
                              : 'Faculty / Department'
                            : registerData.role === 'staff'
                            ? language === 'km'
                              ? 'ការិយាល័យ / មជ្ឈមណ្ឌល'
                              : 'Career Office / Unit'
                            : language === 'km'
                            ? 'ជំនាញឯកទេស'
                            : 'Specialization'}
                        </label>
                        <input
                          id="reg-field"
                          type="text"
                          value={registerData.fieldOfStudy}
                          onChange={(e) =>
                            setRegisterData((prev) => ({ ...prev, fieldOfStudy: e.target.value }))
                          }
                          placeholder={
                            registerData.role === 'student'
                              ? 'e.g. Computer Science & AI'
                              : registerData.role === 'teacher'
                              ? 'e.g. Faculty of Engineering'
                              : 'e.g. Career & Placement Center'
                          }
                          className="w-full bg-slate-50 border border-slate-200/90 rounded-2xl px-3.5 py-2 text-xs font-semibold text-slate-900 placeholder-slate-400 focus:outline-none focus:bg-white focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 transition-all"
                        />
                      </div>

                      <div>
                        <label htmlFor="reg-edu" className="block text-xs font-bold text-slate-700 mb-1.5">
                          {language === 'km' ? 'កម្រិតអប់រំ / បទពិសោធន៍' : 'Education / Level'}
                        </label>
                        <select
                          id="reg-edu"
                          value={registerData.educationLevel}
                          onChange={(e) =>
                            setRegisterData((prev) => ({ ...prev, educationLevel: e.target.value }))
                          }
                          className="w-full bg-slate-50 border border-slate-200/90 rounded-2xl px-3 py-2 text-xs font-bold text-slate-800 focus:outline-none focus:bg-white focus:border-blue-500"
                        >
                          <option value="Undergraduate">{language === 'km' ? 'បរិញ្ញាបត្រ (ឆ្នាំទី១-៤)' : 'Undergraduate (Year 1-4)'}</option>
                          <option value="Postgraduate">{language === 'km' ? 'ក្រោយបរិញ្ញាបត្រ (អនុបណ្ឌិត / បណ្ឌិត)' : 'Postgraduate (Master / PhD)'}</option>
                          <option value="Vocational / TVET">{language === 'km' ? 'វិជ្ជាជីវៈ / សញ្ញាបត្រ TVET' : 'Vocational / TVET Diploma'}</option>
                          <option value="Faculty / Staff">{language === 'km' ? 'គ្រូ / បុគ្គលិកសាកលវិទ្យាល័យ' : 'Faculty / University Staff'}</option>
                          <option value="Fresh Graduate">{language === 'km' ? 'ទើបបញ្ចប់ការសិក្សា' : 'Fresh Graduate'}</option>
                        </select>
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={loading}
                      className="w-full py-3 mt-1 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-2xl shadow-md hover:shadow-lg active:scale-[0.99] transition-all flex items-center justify-center space-x-2 disabled:opacity-50"
                    >
                      <span>
                        {loading
                          ? language === 'km'
                            ? 'កំពុងបង្កើតគណនី...'
                            : 'Creating Account...'
                          : language === 'km'
                          ? 'បង្កើតគណនីឥឡូវនេះ'
                          : 'Create Account'}
                      </span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </motion.form>
                )}
              </AnimatePresence>
            </div>

            {/* Security Footnote */}
            <div className="pt-5 mt-6 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500 font-medium">
              <span className="flex items-center space-x-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                <span>{language === 'km' ? 'សុវត្ថិភាព JWT & Bcrypt' : 'Encrypted Auth Session'}</span>
              </span>
              <span className="text-slate-400">
                {language === 'km' ? 'ឥតគិតថ្លៃសម្រាប់សិស្ស និងស្ថាប័ន' : 'Verified Ecosystem Access'}
              </span>
            </div>
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="border-t border-slate-200/80 py-4 bg-white/70 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between text-xs text-slate-500 gap-2 font-medium">
          <p>
            {language === 'km'
              ? '© ២០២៦ OpportunityHub (OppHub) • ច្រកទ្វារផ្ទៀងផ្ទាត់សុវត្ថិភាព'
              : '© 2026 OpportunityHub (OppHub) • Authentication Gateway'}
          </p>
          <span className="flex items-center space-x-1.5">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
            <span>{language === 'km' ? 'ប្រព័ន្ធដំណើរការប្រក្រតី' : 'All Services Operational'}</span>
          </span>
        </div>
      </footer>
    </div>
  );
}

function LoadingAuth() {
  const { t } = useLanguage();
  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center text-xs font-bold text-slate-500">
      {t('Loading OpportunityHub Auth...', 'កំពុងផ្ទុកទំព័រចូលគណនី...')}
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<LoadingAuth />}>
      <LoginContent />
    </Suspense>
  );
}
