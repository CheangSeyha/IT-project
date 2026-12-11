'use client';

import React, { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Check, Link2, ListPlus, Users } from 'lucide-react';
import { Opportunity, CuratedCollection } from '@/types';
import { fetchCuratedCollections, createCuratedCollection } from '@/services/api';
import { CreateCollectionModal } from './CreateCollectionModal';
import { useLanguage, categoryLabel } from '@/lib/i18n';
import { deadlineInfo } from '@/lib/deadline';
import { Badge, Button, EmptyState, Skeleton } from '@/components/ui';

interface TeacherCurationViewProps {
  /** Listings that collections may point at (and that the create form offers). */
  opportunities: Opportunity[];
  onSelect: (opp: Opportunity) => void;
  /** Teachers, staff and admins can create lists; students only read them. */
  canCreate?: boolean;
}

/** Curated lists: bundles of listings that teachers and career staff put together for a class. */
export const TeacherCurationView: React.FC<TeacherCurationViewProps> = ({ opportunities, onSelect, canCreate = false }) => {
  const [collections, setCollections] = useState<CuratedCollection[] | null>(null);
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const { t, language } = useLanguage();

  useEffect(() => {
    fetchCuratedCollections()
      .then(setCollections)
      .catch(() => setCollections([]));
  }, []);

  const handleShare = async (col: CuratedCollection) => {
    const url = `${window.location.origin}/curated#list-${col.id}`;
    try {
      await navigator.clipboard?.writeText(url);
      setCopiedId(col.id);
      toast.success(t('Link copied', 'បានចម្លងតំណ'), { description: t(`Send it to ${col.targetGroup}.`, `ផ្ញើទៅ ${col.targetGroup}។`) });
      setTimeout(() => setCopiedId(null), 2500);
    } catch {
      toast.error(t("Couldn't copy the link", 'មិនអាចចម្លងតំណបានទេ'));
    }
  };

  const handleAdd = async (draft: CuratedCollection) => {
    try {
      const created = await createCuratedCollection({
        title: draft.title,
        description: draft.description,
        opportunity_ids: draft.opportunityIds,
        target_group: draft.targetGroup,
      });
      setCollections(prev => [created, ...(prev ?? [])]);
      toast.success(t('List published', 'បានផ្សព្វផ្សាយបញ្ជី'), { description: created.title });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("Couldn't publish the list. Try again.", 'មិនអាចផ្សព្វផ្សាយបញ្ជីបានទេ។ សូមព្យាយាមម្តងទៀត។'));
    }
  };

  const byId = new Map(opportunities.map(o => [o.id, o]));

  return (
    <div className="space-y-6">
      {canCreate && collections && collections.length > 0 && (
        <div className="flex justify-end">
          <Button onClick={() => setShowCreate(true)}>
            <ListPlus className="w-4 h-4" aria-hidden />
            {t('New list', 'បញ្ជីថ្មី')}
          </Button>
        </div>
      )}

      {collections === null ? (
        <div className="space-y-4">
          <Skeleton className="h-40" />
          <Skeleton className="h-40" />
        </div>
      ) : collections.length === 0 ? (
        <EmptyState
          icon={Users}
          title={canCreate ? t('Make your first curated list', 'បង្កើតបញ្ជីណែនាំដំបូងរបស់អ្នក') : t('No curated lists yet', 'មិនទាន់មានបញ្ជីណែនាំទេ')}
          description={
            canCreate
              ? t('Pick listings for a class or year group and share one link with them.', 'ជ្រើសឱកាសសម្រាប់ថ្នាក់ ឬឆ្នាំសិក្សា ហើយចែករំលែកតំណតែមួយ។')
              : t('When your teachers or career staff publish lists, they appear here.', 'នៅពេលគ្រូ ឬបុគ្គលិកអាជីពផ្សព្វផ្សាយបញ្ជី វានឹងបង្ហាញនៅទីនេះ។')
          }
          action={
            canCreate && (
              <Button onClick={() => setShowCreate(true)}>
                <ListPlus className="w-4 h-4" aria-hidden />
                {t('New list', 'បញ្ជីថ្មី')}
              </Button>
            )
          }
        />
      ) : (
        collections.map(col => {
          const items = col.opportunityIds.map(id => byId.get(id)).filter((o): o is Opportunity => !!o);
          return (
            <section key={col.id} id={`list-${col.id}`} className="bg-surface border border-line rounded-2xl scroll-mt-24">
              <header className="flex flex-wrap items-start justify-between gap-3 px-5 py-4 border-b border-line">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-lg font-semibold">{col.title}</h2>
                    <Badge tone="teacher">
                      <Users className="w-3.5 h-3.5" aria-hidden />
                      {col.targetGroup}
                    </Badge>
                  </div>
                  {col.description && <p className="text-sm text-muted mt-1 max-w-prose">{col.description}</p>}
                </div>
                <Button variant="secondary" size="sm" onClick={() => handleShare(col)}>
                  {copiedId === col.id ? <Check className="w-4 h-4 text-success-600" aria-hidden /> : <Link2 className="w-4 h-4" aria-hidden />}
                  {copiedId === col.id ? t('Copied', 'បានចម្លង') : t('Copy link', 'ចម្លងតំណ')}
                </Button>
              </header>
              {items.length === 0 ? (
                <p className="px-5 py-4 text-sm text-muted">{t('The listings in this list have closed or been removed.', 'ឱកាសក្នុងបញ្ជីនេះបានបិទ ឬត្រូវបានលុប។')}</p>
              ) : (
                <ul className="divide-y divide-line">
                  {items.map(opp => {
                    const info = deadlineInfo(opp.deadline, language);
                    return (
                      <li key={opp.id}>
                        <button type="button" onClick={() => onSelect(opp)} className="w-full flex items-center gap-4 px-5 py-3 text-left hover:bg-neutral-50">
                          <span className="min-w-0 flex-1">
                            <span className="block text-xs text-muted">
                              {categoryLabel(opp.category, language)} · {opp.organization}
                            </span>
                            <span className="block font-medium leading-snug">{opp.title}</span>
                          </span>
                          <span className={`shrink-0 text-sm tabular-nums ${info.urgent ? 'text-danger-700 font-semibold' : 'text-muted'}`}>{info.label}</span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          );
        })
      )}

      <CreateCollectionModal
        isOpen={showCreate}
        onClose={() => setShowCreate(false)}
        opportunities={opportunities}
        onAddCollection={handleAdd}
      />
    </div>
  );
};
