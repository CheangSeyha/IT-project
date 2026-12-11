'use client';

import React, { useRef, useState } from 'react';
import Link from 'next/link';
import { toast } from 'sonner';
import { FileText, Upload, Trash2, Plus, Loader2 } from 'lucide-react';
import type { CvUploadResult, User } from '@/types';
import { mergeSkills, needsEmailVerification, removeCv, updateUserProfile, uploadCv } from '@/services/api';
import { useLanguage } from '@/lib/i18n';

const MAX_BYTES = 5_000_000; // same as CV_MAX_BYTES on the server (the server is the real check)

interface Props {
  user: User;
  onUserChange: (user: User) => void;
}

/**
 * Upload a CV (PDF) and pick which of the skills found in it go on the profile.
 * The server reads the PDF in memory and does not keep it.
 */
export function CvUploadCard({ user, onUserChange }: Props) {
  const { t } = useLanguage();
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<CvUploadResult | null>(null);
  const [picked, setPicked] = useState<Set<string>>(new Set());

  if (needsEmailVerification(user)) {
    return (
      <Card t={t}>
        <p className="text-xs text-slate-600">
          {t('Confirm your email first, then you can upload a CV.', 'សូមបញ្ជាក់អ៊ីមែលរបស់អ្នកជាមុនសិន ទើបអាចផ្ទុក CV បាន។')}{' '}
          <Link href="/verify-email" className="font-bold text-blue-700 underline">
            {t('Verify your email', 'បញ្ជាក់អ៊ីមែល')}
          </Link>
        </p>
      </Card>
    );
  }

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    setResult(null);
    if (file.size > MAX_BYTES) {
      setError(t('The CV must be 5 MB or smaller.', 'CV ត្រូវមានទំហំមិនលើស 5 MB។'));
      return;
    }
    setBusy(true);
    try {
      const res = await uploadCv(file);
      setResult(res);
      setPicked(new Set(res.new_skills));
      onUserChange({
        ...user,
        cv_filename: res.cv_filename,
        cv_uploaded_at: res.cv_uploaded_at,
        cv_skills: res.suggested_skills.join(', ') || null,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : t('Could not upload the CV', 'មិនអាចផ្ទុក CV បានទេ'));
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  const toggle = (skill: string) =>
    setPicked(prev => {
      const next = new Set(prev);
      if (next.has(skill)) next.delete(skill); else next.add(skill);
      return next;
    });

  const handleAdd = async () => {
    if (!result) return;
    const chosen = result.suggested_skills.filter(s => picked.has(s));
    setBusy(true);
    try {
      const updated = await updateUserProfile({ skills: mergeSkills(user.skills, chosen) });
      onUserChange(updated);
      setResult(null);
      toast.success(t('Skills added to your profile', 'បានបន្ថែមជំនាញទៅប្រវត្តិរូប'));
    } catch (err) {
      setError(err instanceof Error ? err.message : t('Could not save skills', 'មិនអាចរក្សាទុកជំនាញបានទេ'));
    } finally {
      setBusy(false);
    }
  };

  const handleRemove = async () => {
    setBusy(true);
    try {
      await removeCv();
      setResult(null);
      onUserChange({ ...user, cv_filename: null, cv_uploaded_at: null, cv_skills: null });
      toast.success(t('CV removed. Your skills were kept.', 'បានលុប CV។ ជំនាញរបស់អ្នកនៅដដែល។'));
    } catch (err) {
      setError(err instanceof Error ? err.message : t('Could not remove the CV', 'មិនអាចលុប CV បានទេ'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card t={t}>
      <p className="text-xs text-slate-500">
        {t(
          'Upload your CV as a PDF (max 5 MB). We suggest skills from it; you choose which to add. The file itself is not saved.',
          'ផ្ទុក CV ជា PDF (មិនលើស 5 MB)។ យើងនឹងណែនាំជំនាញពីវា ហើយអ្នកជ្រើសរើសដោយខ្លួនឯង។ ឯកសារមិនត្រូវបានរក្សាទុកទេ។',
        )}
      </p>

      {user.cv_filename && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs">
          <span className="flex items-center gap-2 min-w-0">
            <FileText className="w-4 h-4 text-blue-600 shrink-0" />
            <span className="font-semibold text-slate-800 truncate">{user.cv_filename}</span>
            {user.cv_uploaded_at && (
              <span className="text-slate-400 shrink-0">{new Date(user.cv_uploaded_at).toLocaleDateString()}</span>
            )}
          </span>
          <button
            type="button"
            onClick={handleRemove}
            disabled={busy}
            className="flex items-center gap-1 text-rose-600 hover:text-rose-700 font-bold disabled:opacity-50"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>{t('Remove CV', 'លុប CV')}</span>
          </button>
        </div>
      )}

      <label className="flex items-center justify-center gap-2 rounded-xl border-2 border-dashed border-slate-300 hover:border-blue-400 px-4 py-4 text-xs font-bold text-slate-600 cursor-pointer transition-colors">
        {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4 text-blue-600" />}
        <span>{user.cv_filename ? t('Upload a new CV (PDF)', 'ផ្ទុក CV ថ្មី (PDF)') : t('Upload your CV (PDF)', 'ផ្ទុក CV (PDF)')}</span>
        <input
          ref={inputRef}
          type="file"
          accept="application/pdf,.pdf"
          className="sr-only"
          aria-label="Upload your CV"
          disabled={busy}
          onChange={e => handleFile(e.target.files?.[0])}
        />
      </label>

      {error && (
        <p role="alert" className="rounded-xl bg-rose-50 border border-rose-200 px-3 py-2 text-xs text-rose-700">
          {error}
        </p>
      )}

      {result && (
        <div className="space-y-3">
          {result.suggested_skills.length === 0 ? (
            <p className="text-xs text-slate-500 italic">
              {t('No known skills found in this CV. Add them by hand above.', 'រកមិនឃើញជំនាញក្នុង CV នេះទេ។ សូមបន្ថែមដោយដៃ។')}
            </p>
          ) : (
            <>
              <p className="text-xs font-bold text-slate-700">
                {t('Skills found in your CV: tick the ones to add', 'ជំនាញដែលរកឃើញក្នុង CV៖ ជ្រើសរើសដើម្បីបន្ថែម')}
              </p>
              <div className="flex flex-wrap gap-2">
                {result.suggested_skills.map(skill => (
                  <label
                    key={skill}
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-800 cursor-pointer has-[:checked]:bg-blue-50 has-[:checked]:border-blue-300"
                  >
                    <input type="checkbox" checked={picked.has(skill)} onChange={() => toggle(skill)} aria-label={skill} />
                    <span>{skill}</span>
                  </label>
                ))}
              </div>
              <button
                type="button"
                onClick={handleAdd}
                disabled={busy || picked.size === 0}
                className="px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold flex items-center gap-1 shadow-2xs transition-colors disabled:opacity-50"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{t('Add selected to my skills', 'បន្ថែមជំនាញដែលបានជ្រើស')}</span>
              </button>
            </>
          )}
        </div>
      )}
    </Card>
  );
}

function Card({ t, children }: { t: (en: string, km: string) => string; children: React.ReactNode }) {
  return (
    <div className="bg-white rounded-3xl border border-slate-200/90 p-6 shadow-2xs space-y-4">
      <div className="flex items-center space-x-2 border-b border-slate-100 pb-3">
        <FileText className="w-4 h-4 text-blue-600" />
        <h2 className="text-sm font-bold text-slate-900">{t('CV skill suggestions', 'ការណែនាំជំនាញពី CV')}</h2>
      </div>
      {children}
    </div>
  );
}
