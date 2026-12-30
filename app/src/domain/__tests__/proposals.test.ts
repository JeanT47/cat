import { describe, expect, it } from 'vitest';
import { canApply, canCancel, canComment, canDecide, canInvite, canShare, outcomeOf, type ProposalRules } from '../proposals';

const mine = { userId: 'sm-paris', role: 'staffing_manager' as const };
const other = { userId: 'sm-sg', role: 'staffing_manager' as const };
const p = (status: ProposalRules['status']): ProposalRules => ({ createdBy: 'sm-paris', status });

describe('validation outcome', () => {
  it('needs everybody to approve, and one refusal stops it', () => {
    expect(outcomeOf([])).toBe('shared');
    expect(outcomeOf(['pending', 'approved'])).toBe('shared');
    expect(outcomeOf(['approved', 'approved'])).toBe('approved');
    expect(outcomeOf(['approved', 'rejected', 'pending'])).toBe('rejected');
  });
});

describe('who can be invited', () => {
  it('managers and Leadership, the deal account lead, and nobody else; never the creator', () => {
    expect(canInvite({ id: 'sm-sg', role: 'staffing_manager' }, 'sm-paris', 'al01')).toBe(true);
    expect(canInvite({ id: 'lead1', role: 'leadership' }, 'sm-paris', 'al01')).toBe(true);
    expect(canInvite({ id: 'al01', role: 'account_lead' }, 'sm-paris', 'al01')).toBe(true);
    expect(canInvite({ id: 'al02', role: 'account_lead' }, 'sm-paris', 'al01')).toBe(false);
    expect(canInvite({ id: 'sm-paris', role: 'staffing_manager' }, 'sm-paris', 'al01')).toBe(false);
  });
});

describe('who does what', () => {
  it('only the creator shares, applies and cancels, and only in the right status', () => {
    expect(canShare(p('draft'), mine)).toBe(true);
    expect(canShare(p('rejected'), mine)).toBe(true);
    expect(canShare(p('shared'), mine)).toBe(false);
    expect(canShare(p('draft'), other)).toBe(false);
    expect(canApply(p('draft'), mine)).toBe(true);
    expect(canApply(p('approved'), mine)).toBe(true);
    expect(canApply(p('shared'), mine)).toBe(false);
    expect(canApply(p('rejected'), mine)).toBe(false);
    expect(canApply(p('applied'), mine)).toBe(false);
    expect(canApply(p('approved'), other)).toBe(false);
    expect(canApply({ createdBy: 'al01', status: 'draft' }, { userId: 'al01', role: 'account_lead' })).toBe(false);
    expect(canCancel(p('shared'), mine)).toBe(true);
    expect(canCancel(p('applied'), mine)).toBe(false);
  });

  it('an invited person decides once, while the proposal waits', () => {
    expect(canDecide(p('shared'), 'pending')).toBe(true);
    expect(canDecide(p('shared'), 'approved')).toBe(false);
    expect(canDecide(p('shared'), undefined)).toBe(false);
    expect(canDecide(p('approved'), 'pending')).toBe(false);
  });

  it('the creator and the invited people comment, until it is closed', () => {
    expect(canComment(p('shared'), other, ['sm-sg'])).toBe(true);
    expect(canComment(p('shared'), other, [])).toBe(false);
    expect(canComment(p('applied'), mine, [])).toBe(false);
  });
});
