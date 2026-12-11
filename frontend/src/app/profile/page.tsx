'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { toast } from 'sonner';
import { Bell, Check, Circle } from 'lucide-react';
import type { Opportunity, User } from '@/types';
import {
  canGetMatchScores,
  fetchOpportunities,
  getStoredToken,
  getStoredUser,
  needsEmailVerification,
  saveAuthSession,
  updateUserProfile,
} from '@/services/api';
import { useLanguage, roleLabel, categoryLabel } from '@/lib/i18n';
import { EDUCATION_LEVELS, FIELD_SUGGESTIONS, profileCompleteness } from '@/lib/profileOptions';
import { cn } from '@/lib/utils';
import { Navbar } from '@/components/Navbar';
import { RoleGuard } from '@/components/RoleGuard';
import { CvUploadCard } from '@/components/CvUploadCard';
import { SkillsInput } from '@/components/SkillsInput';
import { MatchBadge } from '@/components/MatchBadge';
import { AlertSettingsModal } from '@/components/AlertSettingsModal';
import { Badge, Button, Card, CardHeader, Field, PageHeader, Skeleton, buttonClasses, inputClasses } from '@/components/ui';

function ProfileContent() {
  const { t, language } = useLanguage();
  const [user, setUser] = useState<User | null>(null);
  const [fullName, setFullName] = useState('');
  const [field, setField] = useState('');
  const [education, setEducation] = useState('');
  const [skills, setSkills] = useState('');
  const [saving, setSaving] = useState(false);
  const [showAlerts, setShowAlerts] = useState(false);
  const [matches, setMatches] = useState<Opportunity[] | null>(null);

  useEffect(() => {
    const u = getStoredUser();
    setUser(u);
    setFullName(u?.full_name ?? '');
    setField(u?.field_of_study ?? '');
    setEducation(u?.education_level ?? '');
    setSkills(u?.skills ?? '');
  }, []);

  const applicant = user?.role === 'student' || user?.role === 'public';
  const scored = canGetMatchScores(user);

  // Top matches use the server's score (the same one the catalogue shows).
  useEffect(() => {
    if (!user || !scored) {
      setMatches([]);
      return;
    }
    fetchOpportunities({}, { page: 1, pageSize: 100 })
      .then(page =>
        setMatches(
          page.items
            .filter(o => (o.match_score ?? 0) > 0)
            .sort((a, b) => (b.match_score ?? 0) - (a.match_score ?? 0))
            .slice(0, 4)
        )
      )
      .catch(() => setMatches([]));
  }, [user, scored]);

  const save = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setSaving(true);
    try {
      const updated = await updateUserProfile({
        full_name: fullName.trim(),
        field_of_study: field.trim(),
        ...(applicant ? { education_level: education, skills } : {}),
      });
      setUser(updated);
      toast.success(t('Profile saved', 'បានរក្សាទុកប្រវត្តិរូប'), {
        description: applicant ? t('Match scores now use your new details.', 'ពិន្ទុត្រូវគ្នាប្រើព័ត៌មានថ្មីរបស់អ្នកហើយ។') : undefined,
      });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("Couldn't save your profile. Try again.", 'មិនអាចរក្សាទុកប្រវត្តិរូបបានទេ។ សូមព្យាយាមម្តងទៀត។'));
    } finally {
      setSaving(false);
    }
  };

  const handleCvUserChange = (u: User) => {
    setUser(u);
    setSkills(u.skills ?? '');
    const token = getStoredToken();
    if (token) saveAuthSession(token, u);
  };

  if (!user) return null;
  const completeness = profileCompleteness({ field_of_study: field, education_level: education, skills });

  return (
    <div lang={language} className="min-h-screen bg-paper text-ink">
      <Navbar />
      <main className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
        <PageHeader
          title={t('Your profile', 'ប្រវត្តិរូបរបស់អ្នក')}
          description={
            applicant
              ? t('Your studies and skills decide your match scores.', 'ការសិក្សា និងជំនាញរបស់អ្នក កំណត់ពិន្ទុត្រូវគ្នា។')
              : t('How you appear on the listings you post.', 'របៀបដែលអ្នកបង្ហាញលើឱកាសដែលអ្នកប្រកាស។')
          }
          badge={<Badge tone={user.role === 'teacher' ? 'teacher' : user.role === 'staff' ? 'staff' : 'primary'}>{roleLabel(user.role, language)}</Badge>}
          actions={
            applicant ? (
              <Button variant="secondary" onClick={() => setShowAlerts(true)}>
                <Bell className="w-4 h-4" aria-hidden />
                {t('Match alerts', 'ការជូនដំណឹង')}
              </Button>
            ) : (
              <Link href={user.role === 'teacher' ? '/teacher' : user.role === 'staff' ? '/staff' : '/admin'} className={buttonClasses('secondary')}>
                {t('Go to my postings', 'ទៅការប្រកាសរបស់ខ្ញុំ')}
              </Link>
            )
          }
        />

        <div className={cn('grid gap-6', applicant && 'lg:grid-cols-[1fr_22rem]')}>
          <div className="space-y-6 min-w-0">
            <Card>
              <CardHeader title={t('About you', 'អំពីអ្នក')} />
              <form onSubmit={save} className="p-5 space-y-5">
                <div className="grid sm:grid-cols-2 gap-4">
                  <Field label={t('Full name', 'ឈ្មោះពេញ')} htmlFor="pf-name">
                    <input id="pf-name" value={fullName} onChange={e => setFullName(e.target.value)} className={inputClasses} />
                  </Field>
                  <Field label={t('Email', 'អ៊ីមែល')} htmlFor="pf-email" hint={needsEmailVerification(user) ? t('Not verified yet', 'មិនទាន់បានបញ្ជាក់') : undefined}>
                    <input id="pf-email" value={user.email} disabled className={inputClasses} />
                  </Field>
                  <Field label={applicant ? t('Field of study', 'ជំនាញសិក្សា') : t('Department or faculty', 'ដេប៉ាតឺម៉ង់ ឬមហាវិទ្យាល័យ')} htmlFor="pf-field">
                    <input id="pf-field" list="pf-field-list" value={field} onChange={e => setField(e.target.value)} className={inputClasses} />
                    <datalist id="pf-field-list">
                      {FIELD_SUGGESTIONS.map(f => (
                        <option key={f} value={f} />
                      ))}
                    </datalist>
                  </Field>
                  {applicant && (
                    <Field label={t('Education level', 'កម្រិតសិក្សា')} htmlFor="pf-edu">
                      <select id="pf-edu" value={education} onChange={e => setEducation(e.target.value)} className={inputClasses}>
                        <option value="">{t('Choose…', 'ជ្រើសរើស…')}</option>
                        {EDUCATION_LEVELS.map(l => (
                          <option key={l.value} value={l.value}>
                            {language === 'km' ? l.km : l.en}
                          </option>
                        ))}
                        {education && !EDUCATION_LEVELS.some(l => l.value === education) && <option value={education}>{education}</option>}
                      </select>
                    </Field>
                  )}
                </div>
                {applicant && (
                  <Field label={t('Skills', 'ជំនាញ')} htmlFor="pf-skills" hint={t('Skills count for 60% of the match score.', 'ជំនាញមានទម្ងន់ ៦០% នៃពិន្ទុត្រូវគ្នា។')}>
                    <SkillsInput id="pf-skills" value={skills} onChange={setSkills} />
                  </Field>
                )}
                <div className="flex justify-end pt-2 border-t border-line">
                  <Button type="submit" disabled={saving} className="mt-3">
                    {saving ? t('Saving…', 'កំពុងរក្សាទុក…') : t('Save changes', 'រក្សាទុកការផ្លាស់ប្តូរ')}
                  </Button>
                </div>
              </form>
            </Card>

            {applicant && <CvUploadCard user={{ ...user, skills }} onUserChange={handleCvUserChange} />}
          </div>

          {applicant && (
            <div className="space-y-6">
              <Card className="p-5">
                <div className="flex items-baseline justify-between">
                  <h2 className="text-lg font-semibold">{t('Profile strength', 'ភាពពេញលេញនៃប្រវត្តិរូប')}</h2>
                  <span className="font-display text-2xl font-bold tabular-nums">{completeness.percent}%</span>
                </div>
                <div
                  className="mt-3 h-2 rounded-full bg-neutral-100 overflow-hidden"
                  role="progressbar"
                  aria-label={t('Profile strength', 'ភាពពេញលេញនៃប្រវត្តិរូប')}
                  aria-valuenow={completeness.percent}
                  aria-valuemin={0}
                  aria-valuemax={100}
                >
                  <div className="h-full bg-primary-600 transition-all" style={{ width: `${completeness.percent}%` }} />
                </div>
                <ul className="mt-4 space-y-2 text-sm">
                  {completeness.parts.map(p => (
                    <li key={p.key} className={cn('flex items-center gap-2', p.done ? 'text-ink' : 'text-muted')}>
                      {p.done ? <Check className="w-4 h-4 text-success-600" aria-hidden /> : <Circle className="w-4 h-4" aria-hidden />}
                      {language === 'km' ? p.km : p.en}
                    </li>
                  ))}
                </ul>
              </Card>

              <Card>
                <CardHeader title={t('Your top matches', 'ឱកាសដែលត្រូវនឹងអ្នកបំផុត')} />
                <div className="p-5">
                  {!scored ? (
                    <p className="text-sm text-muted">
                      {needsEmailVerification(user)
                        ? t('Verify your email to see match scores.', 'សូមបញ្ជាក់អ៊ីមែល ដើម្បីមើលពិន្ទុត្រូវគ្នា។')
                        : t('Add your field, level or skills and save to see match scores.', 'បន្ថែមជំនាញសិក្សា កម្រិត ឬជំនាញ ហើយរក្សាទុក ដើម្បីមើលពិន្ទុ។')}
                    </p>
                  ) : matches === null ? (
                    <div className="space-y-3">
                      <Skeleton className="h-12" />
                      <Skeleton className="h-12" />
                    </div>
                  ) : matches.length === 0 ? (
                    <p className="text-sm text-muted">{t('No matches yet. Try adding more skills.', 'មិនទាន់មានទេ។ សាកល្បងបន្ថែមជំនាញ។')}</p>
                  ) : (
                    <ul className="divide-y divide-line -my-2">
                      {matches.map(opp => (
                        <li key={opp.id} className="py-3">
                          <Link href={`/opportunities/${opp.id}`} className="group block">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs text-muted">{categoryLabel(opp.category, language)}</span>
                              <MatchBadge score={opp.match_score} language={language} size="xs" />
                            </div>
                            <p className="font-medium leading-snug group-hover:text-primary-700">{opp.title}</p>
                            <p className="text-sm text-muted">{opp.organization}</p>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  )}
                  {scored && (
                    <Link href="/opportunities?match=high" className="mt-4 inline-block text-sm font-semibold text-primary-700 hover:underline underline-offset-4">
                      {t('See all strong matches', 'មើលឱកាសដែលត្រូវខ្លាំងទាំងអស់')}
                    </Link>
                  )}
                </div>
              </Card>
            </div>
          )}
        </div>
      </main>

      <AlertSettingsModal isOpen={showAlerts} onClose={() => setShowAlerts(false)} />
    </div>
  );
}

export default function ProfilePage() {
  return (
    <RoleGuard>
      <ProfileContent />
    </RoleGuard>
  );
}
