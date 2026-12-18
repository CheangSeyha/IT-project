'use client';

import React, { useEffect, useMemo } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { FileText, Plus } from 'lucide-react';
import { useLanguage } from '@/lib/i18n';
import { deadlineInfo } from '@/lib/deadline';
import { useMyPostings } from '@/hooks/useMyPostings';
import { Navbar } from '@/components/Navbar';
import { MyPostingsList } from '@/components/MyPostingsList';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { OpportunityForm, PosterRole } from '@/components/OpportunityForm';
import { Badge, Button, PageHeader, Tabs } from '@/components/ui';
import type { TabItem } from '@/components/ui';

export interface WorkspaceTab {
  /** Also the ?tab= value in the URL. */
  id: string;
  label: string;
  icon?: React.ComponentType<{ className?: string }>;
  render: () => React.ReactNode;
}

/**
 * The teacher and staff workspace: "My postings" (only what this user posted, with Edit and a confirmed Delete)
 * plus an optional role tab. ?tab= picks the tab and ?new=1 opens the post form, so the navbar can link straight in.
 */
export function PostingsWorkspace({
  role,
  title,
  description,
  extraTab,
}: {
  role: PosterRole;
  title: string;
  description: string;
  extraTab?: WorkspaceTab;
}) {
  const { t, language } = useLanguage();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const my = useMyPostings();
  const tab = extraTab && params.get('tab') === extraTab.id ? extraTab.id : 'postings';

  const replaceParams = (change: (p: URLSearchParams) => void) => {
    const next = new URLSearchParams(params.toString());
    change(next);
    const qs = next.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  };

  // "+ Post opportunity" in the navbar links here with ?new=1.
  const wantsNew = params.get('new') === '1';
  const { openNew } = my;
  useEffect(() => {
    if (!wantsNew) return;
    openNew();
    replaceParams(p => p.delete('new'));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wantsNew, openNew]);

  const stats = useMemo(() => {
    let open = 0;
    let soon = 0;
    let closed = 0;
    for (const p of my.postings) {
      const d = deadlineInfo(p.deadline, language);
      if (d.closed) closed++;
      else {
        open++;
        if (d.closingSoon) soon++;
      }
    }
    return { open, soon, closed };
  }, [my.postings, language]);

  const tabs: TabItem<string>[] = [
    { id: 'postings', label: t('My postings', 'ការបង្ហោះរបស់ខ្ញុំ'), icon: FileText, count: my.state === 'ready' ? my.postings.length : undefined },
    ...(extraTab ? [{ id: extraTab.id, label: extraTab.label, icon: extraTab.icon }] : []),
  ];

  return (
    <div lang={language} className="min-h-screen flex flex-col bg-paper text-ink">
      <Navbar />
      <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        <PageHeader
          title={title}
          description={description}
          badge={<Badge tone={role}>{role === 'teacher' ? t('Teacher', 'គ្រូ') : t('Staff', 'បុគ្គលិក')}</Badge>}
          actions={
            <Button onClick={my.openNew}>
              <Plus className="w-4 h-4" />
              {t('Post opportunity', 'បង្ហោះឱកាស')}
            </Button>
          }
        />

        {my.state === 'ready' && my.postings.length > 0 && (
          <dl className="grid grid-cols-3 gap-3">
            <Stat label={t('Open now', 'កំពុងបើក')} value={stats.open} />
            <Stat label={t('Closing in 14 days', 'បិទក្នុង ១៤ ថ្ងៃ')} value={stats.soon} highlight={stats.soon > 0} />
            <Stat label={t('Closed', 'បានបិទ')} value={stats.closed} />
          </dl>
        )}

        {tabs.length > 1 && (
          <Tabs
            items={tabs}
            value={tab}
            label={t('Workspace sections', 'ផ្នែកនៃកន្លែងធ្វើការ')}
            onChange={id => replaceParams(p => (id === 'postings' ? p.delete('tab') : p.set('tab', id)))}
          />
        )}

        <div role={tabs.length > 1 ? 'tabpanel' : undefined}>
          {tab === 'postings' ? (
            <MyPostingsList
              postings={my.postings}
              state={my.state}
              errorMessage={my.error}
              onRetry={my.reload}
              onCreate={my.openNew}
              onEdit={my.openEdit}
              onDelete={my.askDelete}
            />
          ) : (
            extraTab?.render()
          )}
        </div>
      </main>

      <OpportunityForm
        role={role}
        isOpen={my.formOpen}
        editing={my.editing}
        onClose={my.closeForm}
        onCreated={my.added}
        onUpdated={my.updated}
      />
      <ConfirmDialog
        isOpen={!!my.deleting}
        busy={my.deleteBusy}
        title={t('Delete this posting?', 'លុបការបង្ហោះនេះ?')}
        message={
          my.deleting
            ? t(
                `“${my.deleting.title}” will be removed from Explore and from students' lists. This can't be undone.`,
                `“${my.deleting.title}” នឹងត្រូវដកចេញពីទំព័រស្វែងរក និងបញ្ជីរបស់សិស្ស។ មិនអាចត្រឡប់វិញបានទេ។`
              )
            : ''
        }
        onConfirm={my.confirmDelete}
        onCancel={my.cancelDelete}
      />
    </div>
  );
}

function Stat({ label, value, highlight = false }: { label: string; value: number; highlight?: boolean }) {
  return (
    <div className={`rounded-2xl border px-4 py-3 ${highlight ? 'border-accent-300 bg-accent-50' : 'border-line bg-surface'}`}>
      <dt className="text-xs sm:text-sm text-muted">{label}</dt>
      <dd className="font-display text-2xl font-bold text-ink tabular-nums mt-0.5">{value}</dd>
    </div>
  );
}
