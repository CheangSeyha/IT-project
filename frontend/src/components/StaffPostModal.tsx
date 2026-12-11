'use client';

import React from 'react';
import { Opportunity } from '@/types';
import { OpportunityForm } from './OpportunityForm';

interface StaffPostModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAddOpportunity: (opp: Opportunity) => void;
  /** When set, the form opens pre-filled and saves changes to this listing. */
  editing?: Opportunity | null;
  onUpdateOpportunity?: (opp: Opportunity) => void;
}

/** Staff "Post opportunity" dialog: the shared form with staff defaults (category Job, on site). */
export const StaffPostModal: React.FC<StaffPostModalProps> = ({ isOpen, onClose, onAddOpportunity, editing = null, onUpdateOpportunity }) => (
  <OpportunityForm
    role="staff"
    isOpen={isOpen}
    onClose={onClose}
    editing={editing}
    onCreated={onAddOpportunity}
    onUpdated={onUpdateOpportunity}
  />
);
