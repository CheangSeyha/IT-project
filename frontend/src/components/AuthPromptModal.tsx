'use client';

import React from 'react';
import Link from 'next/link';
import { motion, AnimatePresence } from 'framer-motion';
import { Opportunity } from '@/types';
import { categoryLabel, useLanguage } from '@/lib/i18n';
import {
  X,
  GraduationCap,
  Lock,
  ArrowRight,
  UserCheck,
  Building,
  CheckCircle2,
} from 'lucide-react';

interface AuthPromptModalProps {
  isOpen: boolean;
  onClose: () => void;
  opportunity: Opportunity | null;
}

export const AuthPromptModal: React.FC<AuthPromptModalProps> = ({
  isOpen,
  onClose,
  opportunity,
}) => {
  const { t, language } = useLanguage();
  if (!isOpen || !opportunity) return null;

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
        {/* Backdrop */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 bg-slate-900/60 backdrop-blur-md"
        />

        {/* Modal Window */}
        <motion.div
          initial={{ scale: 0.95, opacity: 0, y: 15 }}
          animate={{ scale: 1, opacity: 1, y: 0 }}
          exit={{ scale: 0.95, opacity: 0, y: 15 }}
          className="relative bg-white rounded-3xl max-w-md w-full overflow-hidden shadow-2xl border border-slate-200/90 z-10"
        >
          {/* Top Header */}
          <div className="p-6 bg-gradient-to-br from-blue-600 via-indigo-600 to-violet-600 text-white relative">
            <button
              onClick={onClose}
              aria-label={t('Close', 'បិទ')}
              className="absolute top-4 right-4 p-1.5 rounded-full bg-white/20 hover:bg-white/30 text-white transition-colors"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="w-12 h-12 rounded-2xl bg-white/20 backdrop-blur-md flex items-center justify-center mb-3 shadow-inner">
              <GraduationCap className="w-6 h-6 text-white" />
            </div>

            <h3 className="text-lg font-black tracking-tight">Sign In to Continue</h3>
            <p className="text-xs text-blue-100 mt-1 leading-relaxed">
              Sign in or create a free <span className="font-bold underline">Student</span> account to apply for opportunities, save bookmarks, and track your application progress.
            </p>
          </div>

          {/* Opportunity Preview Snippet */}
          <div className="p-5 border-b border-slate-100 bg-slate-50/70">
            <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 mb-1">
              Selected Opportunity:
            </div>
            <div className="flex items-start justify-between gap-2">
              <div>
                <h4 className="text-xs font-black text-slate-900 line-clamp-1">{opportunity.title}</h4>
                <p className="text-[0.75rem] text-slate-500 flex items-center space-x-1 mt-0.5">
                  <Building className="w-3 h-3 text-slate-400" />
                  <span>{opportunity.organization}</span>
                </p>
              </div>
              <span className="text-[0.7rem] font-bold px-2 py-0.5 rounded-full bg-blue-100 text-blue-800 uppercase shrink-0">
                {categoryLabel(opportunity.category, language)}
              </span>
            </div>
          </div>

          {/* Action Options */}
          <div className="p-6 space-y-3">
            <Link
              href="/login?mode=signin"
              onClick={onClose}
              className="w-full py-3 px-4 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white text-xs font-bold rounded-2xl shadow-sm flex items-center justify-between transition-all group"
            >
              <div className="flex items-center space-x-2.5">
                <div className="w-7 h-7 rounded-xl bg-white/15 flex items-center justify-center">
                  <Lock className="w-4 h-4" />
                </div>
                <div className="text-left">
                  <p className="font-extrabold leading-tight">Sign In to Your Account</p>
                  <p className="text-[10px] text-blue-100 font-normal">Access your profile & tracker</p>
                </div>
              </div>
              <ArrowRight className="w-4 h-4 text-blue-200 group-hover:translate-x-1 transition-transform" />
            </Link>

            <Link
              href="/login?mode=register&role=student"
              onClick={onClose}
              className="w-full py-3 px-4 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-2xl shadow-sm flex items-center justify-between transition-all group"
            >
              <div className="flex items-center space-x-2.5">
                <div className="w-7 h-7 rounded-xl bg-white/10 flex items-center justify-center">
                  <UserCheck className="w-4 h-4" />
                </div>
                <div className="text-left">
                  <p className="font-extrabold leading-tight">{t('Create Student Account', 'បង្កើតគណនីសិស្ស')}</p>
                  <p className="text-[0.7rem] text-slate-300 font-normal">{t('Free registration for students', 'ចុះឈ្មោះដោយឥតគិតថ្លៃសម្រាប់សិស្ស')}</p>
                </div>
              </div>
              <ArrowRight className="w-4 h-4 text-slate-300 group-hover:translate-x-1 transition-transform" />
            </Link>
          </div>

          {/* Micro Perks Footer */}
          <div className="px-6 py-3 bg-slate-50 border-t border-slate-100 flex items-center justify-between text-[0.75rem] text-slate-500">
            <span className="flex items-center space-x-1">
              <CheckCircle2 className="w-3 h-3 text-emerald-600" />
              <span>{t('Verified Portals Only', 'តែប្រភពដែលបានផ្ទៀងផ្ទាត់')}</span>
            </span>
            <span className="flex items-center space-x-1">
              <CheckCircle2 className="w-3 h-3 text-blue-600" />
              <span>{t('Free Student Access', 'ប្រើប្រាស់ឥតគិតថ្លៃសម្រាប់សិស្ស')}</span>
            </span>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
