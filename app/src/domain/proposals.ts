/**
 * A proposal is a staffing plan that the assistant prepared, plus what happens around it: sharing it with colleagues
 * who validate it together, then applying it. Pure rules, no database.
 *
 *   draft --share--> shared --everybody approves--> approved --apply--> applied
 *                       |--one refusal--> rejected --share again / cancel
 *   draft or approved --apply--> applied (a manager who needs nobody's opinion applies at once)
 *
 * - Only the creator shares, applies or cancels. Applying changes staffing, so it also needs a role that may change staffing.
 * - Everybody invited must approve; one refusal stops it and the creator reads the comment.
 * - Only staffing managers, Leadership and the account lead of the deal can be invited.
 */
import type { Role } from './types';

export type ProposalStatus = 'draft' | 'shared' | 'approved' | 'rejected' | 'applied' | 'cancelled';
export type Decision = 'pending' | 'approved' | 'rejected';

export const STATUS_LABEL: Record<ProposalStatus, string> = {
  draft: 'Draft', shared: 'Waiting for validation', approved: 'Validated', rejected: 'Refused', applied: 'Applied', cancelled: 'Cancelled',
};

export interface ProposalRules {
  createdBy: string;
  status: ProposalStatus;
}

export interface Actor {
  userId: string;
  role: Role;
}

const CAN_CHANGE_STAFFING: Role[] = ['staffing_manager', 'leadership'];

/** Where a proposal stands once the invited people have (or have not yet) answered. */
export function outcomeOf(decisions: Decision[]): 'shared' | 'approved' | 'rejected' {
  if (decisions.includes('rejected')) return 'rejected';
  return decisions.length > 0 && decisions.every((d) => d === 'approved') ? 'approved' : 'shared';
}

/** Whether `candidate` may be asked to validate a proposal on a deal: not the creator, and a manager, Leadership or the deal's account lead. */
export function canInvite(candidate: { id: string; role: Role }, creatorId: string, dealAccountLeadId: string): boolean {
  if (candidate.id === creatorId) return false;
  return candidate.role !== 'account_lead' || candidate.id === dealAccountLeadId;
}

export const canShare = (p: ProposalRules, v: Actor): boolean => p.createdBy === v.userId && (p.status === 'draft' || p.status === 'rejected');
export const canApply = (p: ProposalRules, v: Actor): boolean => p.createdBy === v.userId && CAN_CHANGE_STAFFING.includes(v.role) && (p.status === 'draft' || p.status === 'approved');
export const canCancel = (p: ProposalRules, v: Actor): boolean => p.createdBy === v.userId && ['draft', 'shared', 'approved', 'rejected'].includes(p.status);
/** An invited person decides while the proposal waits and their own answer is still open. */
export const canDecide = (p: ProposalRules, myDecision: Decision | undefined): boolean => p.status === 'shared' && myDecision === 'pending';
/** The creator and the invited people talk on it, until it is applied or cancelled. */
export const canComment = (p: ProposalRules, v: Actor, invited: string[]): boolean =>
  !['applied', 'cancelled'].includes(p.status) && (p.createdBy === v.userId || invited.includes(v.userId));
