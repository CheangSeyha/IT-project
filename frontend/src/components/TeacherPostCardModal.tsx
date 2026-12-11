'use client';

import React from 'react';
import { Opportunity } from '@/types';
import { OpportunityForm } from './OpportunityForm';

interface TeacherPostCardModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCardCreated: (opp: Opportunity) => void;
  /** When set, the form opens pre-filled and saves changes to this listing. */
  editing?: Opportunity | null;
  onCardUpdated?: (opp: Opportunity) => void;
}

/** Teacher "Post opportunity" dialog: the shared form with teacher defaults (category School work, hybrid). */
export const TeacherPostCardModal: React.FC<TeacherPostCardModalProps> = ({ isOpen, onClose, onCardCreated, editing = null, onCardUpdated }) => (
  <OpportunityForm
    role="teacher"
    isOpen={isOpen}
    onClose={onClose}
    editing={editing}
    onCreated={onCardCreated}
    onUpdated={onCardUpdated}
  />
);
