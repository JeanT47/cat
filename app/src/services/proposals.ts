/**
 * Shared staffing proposals (doc 15). The assistant prepares a staffing plan; the manager can apply it at once (after a confirmation),
 * or share it with colleagues who validate it together first. Applying changes staffing, sends the information to the people concerned
 * (a Slack message to each person, an email to the account lead) and is written to the audit trail.
 *
 * Every function checks the viewer: a proposal is visible to its creator, the people invited, and Leadership; what each line shows
 * is filtered by what the viewer may see of people. Nothing is applied without the creator's click.
 */
import { getIndex } from '@/db/repository';
import {
  addProposalComment, audit, createProposal, getPlan, getProposal, listProposalComments, listProposals, listReviews, listSlack, proposalOfPlan,
  replaceReviews, saveDraft, saveReviewDecision, saveSlackDraft, setProposalStatus, type ProposalComment, type ProposalReview, type StoredProposal,
} from '@/db/store';
import type { Viewer } from '@/domain/alerts/engine';
import {
  canApply, canCancel, canComment, canDecide, canInvite, canShare, outcomeOf, STATUS_LABEL, type Decision, type ProposalStatus,
} from '@/domain/proposals';
import type { Role } from '@/domain/types';
import { realSendConfigured, sendTest, simulateSend } from './email';
import { applyPlanLine, checkPlanLine } from './plans';
import { canSeePerson } from './rights';
import { simulatePost } from './slack';

const ROLE_LABEL: Record<Role, string> = { account_lead: 'Account lead', staffing_manager: 'Staffing manager', leadership: 'Leadership' };
const today = (): string => getIndex().snapshot.today;
const userName = (id: string): string => getIndex().snapshot.users.find((u) => u.id === id)?.name ?? id;

export interface ProposalLine {
  roleLabel: string;
  /** The person's name, or a neutral label when the viewer may not see that person. */
  person: string;
  personLink?: string;
  where?: string;
  matchScore?: number;
  note?: string;
}

export interface ProposalCard {
  id: string;
  planId: string;
  dealId: string;
  dealName: string;
  createdBy: string;
  createdByName: string;
  createdOn: string;
  status: ProposalStatus;
  statusLabel: string;
  lines: ProposalLine[];
  reviews: { name: string; decision: Decision; comment?: string; decidedOn?: string }[];
  comments: { author: string; text: string; onDay: string }[];
  can: { apply: boolean; share: boolean; decide: boolean; comment: boolean; cancel: boolean };
  /** People who may be asked to validate (only filled when the viewer can share). */
  invitees: { id: string; name: string; roleLabel: string }[];
  /** What goes out when the proposal is applied, so the confirmation shows it. */
  info: { slackTo: string[]; email?: { to: string; subject: string; body: string } };
}

/** Whether the viewer may open this proposal: its creator, an invited person, or Leadership. */
function visibleTo(viewer: Viewer, p: StoredProposal, reviews: ProposalReview[]): boolean {
  return viewer.role === 'leadership' || p.createdBy === viewer.userId || reviews.some((r) => r.reviewer === viewer.userId);
}

function load(viewer: Viewer, id: string): { proposal: StoredProposal; reviews: ProposalReview[] } {
  const proposal = getProposal(id);
  const reviews = proposal ? listReviews(id) : [];
  if (!proposal || !visibleTo(viewer, proposal, reviews)) throw new Error('Unknown proposal.');
  return { proposal, reviews };
}

/** The lines that would be applied: the plan lines that name a person. */
function applicableLines(planId: string): { roleId: string; personId: string }[] {
  return (getPlan(planId)?.plan ?? []).filter((l): l is { roleId: string; personId: string } & typeof l => Boolean(l.personId)).map((l) => ({ roleId: l.roleId, personId: l.personId }));
}

/** The email to the account lead and the Slack messages that go out when the plan is applied. */
function infoFor(proposal: StoredProposal): ProposalCard['info'] {
  const ix = getIndex();
  const deal = ix.deal.get(proposal.dealId);
  const lines = applicableLines(proposal.planId);
  const slackTo = lines.map((l) => ix.person.get(l.personId)?.name ?? l.personId);
  if (!deal || lines.length === 0) return { slackTo };
  const lead = ix.snapshot.users.find((u) => u.id === deal.accountLeadId);
  const sender = userName(proposal.createdBy);
  const list = lines.map((l) => {
    const role = ix.role.get(l.roleId);
    return `- ${role?.seniority} ${ix.skill.get(role?.skillId ?? '')?.name}: ${ix.person.get(l.personId)?.name}`;
  });
  return {
    slackTo,
    email: {
      to: lead?.name ?? deal.accountLeadId,
      subject: `Staffing confirmed: ${deal.name}`,
      body: [`Hi ${lead?.name.split(' ')[0] ?? ''},`, '', `The staffing of "${deal.name}" (${deal.start} to ${deal.end}) is confirmed:`, ...list, '', 'Each person has been told by Slack.', '', 'Best,', sender].join('\n'),
    },
  };
}

/** Everything the card shows, filtered for the viewer. */
export function cardOf(viewer: Viewer, id: string): ProposalCard {
  const { proposal, reviews } = load(viewer, id);
  const ix = getIndex();
  const plan = getPlan(proposal.planId);
  const deal = ix.deal.get(proposal.dealId);
  const actor = { userId: viewer.userId, role: viewer.role };
  const mine = reviews.find((r) => r.reviewer === viewer.userId)?.decision;
  const invited = reviews.map((r) => r.reviewer);
  const sharing = canShare(proposal, actor);

  const lines: ProposalLine[] = (plan?.plan ?? []).map((l) => {
    const role = ix.role.get(l.roleId);
    const person = l.personId ? ix.person.get(l.personId) : undefined;
    const seen = person && canSeePerson(ix, viewer, person.id);
    return {
      roleLabel: `${role?.seniority ?? ''} ${ix.skill.get(role?.skillId ?? '')?.name ?? ''}`.trim(),
      person: !person ? 'nobody' : seen ? person.name : 'A consultant',
      personLink: seen ? `/people/${person.id}` : undefined,
      where: person ? ix.location.get(person.locationId)?.name : undefined,
      matchScore: l.matchScore,
      note: l.note,
    };
  });

  return {
    id: proposal.id, planId: proposal.planId, dealId: proposal.dealId, dealName: deal?.name ?? proposal.dealId,
    createdBy: proposal.createdBy, createdByName: userName(proposal.createdBy), createdOn: proposal.createdOn,
    status: proposal.status, statusLabel: STATUS_LABEL[proposal.status], lines,
    reviews: reviews.map((r) => ({ name: userName(r.reviewer), decision: r.decision, comment: r.comment, decidedOn: r.decidedOn })),
    comments: listProposalComments(id).map((c: ProposalComment) => ({ author: userName(c.author), text: c.text, onDay: c.onDay })),
    can: {
      apply: canApply(proposal, actor) && applicableLines(proposal.planId).length > 0,
      share: sharing,
      decide: canDecide(proposal, mine),
      comment: canComment(proposal, actor, invited),
      cancel: canCancel(proposal, actor),
    },
    invitees: sharing && deal ? inviteesFor(proposal, deal.accountLeadId) : [],
    info: infoFor(proposal),
  };
}

function inviteesFor(proposal: StoredProposal, accountLeadId: string): ProposalCard['invitees'] {
  return getIndex().snapshot.users
    .filter((u) => canInvite(u, proposal.createdBy, accountLeadId))
    .map((u) => ({ id: u.id, name: u.name, roleLabel: ROLE_LABEL[u.role] }));
}

/** The proposals the viewer can open, newest first: the ones they made, the ones they were asked to validate, and all for Leadership. */
export function listFor(viewer: Viewer): { card: ProposalCard; toDecide: boolean }[] {
  return listProposals()
    .filter((p) => visibleTo(viewer, p, listReviews(p.id)))
    .map((p) => { const card = cardOf(viewer, p.id); return { card, toDecide: card.can.decide }; });
}

/** Number of proposals waiting for this viewer's answer (for the menu). */
export const waitingForCount = (viewer: Viewer): number =>
  listProposals().filter((p) => p.status === 'shared' && listReviews(p.id).some((r) => r.reviewer === viewer.userId && r.decision === 'pending')).length;

/** Makes the proposal of a plan the assistant just prepared (once per plan). */
export function createForPlan(viewer: Viewer, planId: string): StoredProposal {
  const plan = getPlan(planId);
  if (!plan) throw new Error('Unknown plan.');
  return proposalOfPlan(planId) ?? createProposal(viewer.userId, today(), planId, plan.dealId);
}

/** A short Slack message (simulated: it stays in the app's Slack feed) to somebody, pointing at the proposal. */
function notify(actor: string, toUserId: string, text: string, proposalId: string): void {
  const message = saveSlackDraft(actor, { channel: `@${userName(toUserId)}`, text, link: `/validations/${proposalId}` });
  simulatePost(actor, message.id);
}

/** Asks colleagues to validate the proposal together. Everybody must approve. */
export function share(viewer: Viewer, id: string, reviewerIds: string[], note?: string): void {
  const { proposal } = load(viewer, id);
  if (!canShare(proposal, { userId: viewer.userId, role: viewer.role })) throw new Error('Only the creator can share a draft or a refused proposal.');
  const ids = [...new Set(reviewerIds)];
  if (ids.length === 0) throw new Error('Choose at least one person.');
  const deal = getIndex().deal.get(proposal.dealId);
  const users = getIndex().snapshot.users;
  for (const reviewer of ids) {
    const user = users.find((u) => u.id === reviewer);
    if (!user || !deal || !canInvite(user, proposal.createdBy, deal.accountLeadId)) throw new Error(`${user?.name ?? reviewer} cannot be asked to validate this proposal.`);
  }
  replaceReviews(id, ids);
  setProposalStatus(viewer.userId, today(), id, 'shared', 'share', { reviewers: ids });
  if (note?.trim()) addProposalComment(viewer.userId, today(), id, note.trim());
  for (const reviewer of ids) notify(viewer.userId, reviewer, `${userName(viewer.userId)} asks you to validate a staffing proposal for ${deal?.name}.`, id);
}

/** An invited person approves or refuses. A refusal needs a reason. The result is told to the creator. */
export function decide(viewer: Viewer, id: string, decision: 'approve' | 'reject', comment?: string): void {
  const { proposal, reviews } = load(viewer, id);
  const mine = reviews.find((r) => r.reviewer === viewer.userId)?.decision;
  if (!canDecide(proposal, mine)) throw new Error('You have nothing to answer on this proposal.');
  if (decision === 'reject' && !comment?.trim()) throw new Error('Say why you refuse, so the creator can fix it.');
  const value = decision === 'approve' ? 'approved' : 'rejected';
  saveReviewDecision(viewer.userId, today(), id, value, comment?.trim() || undefined);
  const outcome = outcomeOf(listReviews(id).map((r) => r.decision));
  if (outcome !== proposal.status) {
    setProposalStatus(viewer.userId, today(), id, outcome, outcome);
    const deal = getIndex().deal.get(proposal.dealId)?.name;
    notify(viewer.userId, proposal.createdBy, outcome === 'approved' ? `Everybody validated your staffing proposal for ${deal}. You can apply it.` : `${userName(viewer.userId)} refused your staffing proposal for ${deal}.`, id);
  }
}

export function comment(viewer: Viewer, id: string, text: string): void {
  const { proposal, reviews } = load(viewer, id);
  if (!canComment(proposal, { userId: viewer.userId, role: viewer.role }, reviews.map((r) => r.reviewer))) throw new Error('You cannot comment on this proposal.');
  if (!text.trim()) throw new Error('Write something first.');
  addProposalComment(viewer.userId, today(), id, text.trim());
}

export function cancel(viewer: Viewer, id: string): void {
  const { proposal } = load(viewer, id);
  if (!canCancel(proposal, { userId: viewer.userId, role: viewer.role })) throw new Error('You cannot cancel this proposal.');
  setProposalStatus(viewer.userId, today(), id, 'cancelled', 'cancel');
}

/**
 * Applies the plan: every line is checked first (nothing changes if one fails, and the reason says which), then the people are assigned.
 * With `sendInfo`, each person gets their Slack message (simulated) and the account lead gets the email (to the test inbox when real sending is
 * configured, otherwise simulated). The confirmation the viewer gave covers exactly what `cardOf` shows in `info`.
 */
export async function apply(viewer: Viewer, id: string, sendInfo: boolean): Promise<{ assigned: number; emailed: boolean; emailError?: string }> {
  const { proposal } = load(viewer, id);
  if (!canApply(proposal, { userId: viewer.userId, role: viewer.role })) throw new Error('This proposal cannot be applied now: only its creator applies it, once it is a draft or validated.');
  const lines = applicableLines(proposal.planId);
  if (lines.length === 0) throw new Error('Nobody is proposed in this plan.');
  for (const l of lines) checkPlanLine(viewer, proposal.planId, l.roleId, l.personId);

  const info = infoFor(proposal);
  const before = new Set(listSlack().map((m) => m.id));
  for (const l of lines) applyPlanLine(viewer, proposal.planId, l.roleId, l.personId);
  setProposalStatus(viewer.userId, today(), id, 'applied', 'apply', { lines: lines.length, sendInfo });

  let emailed = false;
  let emailError: string | undefined;
  if (sendInfo) {
    for (const m of listSlack()) if (!before.has(m.id) && m.status === 'draft' && m.channel.startsWith('@')) simulatePost(viewer.userId, m.id);
    if (info.email) {
      const message = saveDraft(viewer.userId, info.email.to, info.email.subject, info.email.body);
      try {
        if (realSendConfigured()) await sendTest(viewer.userId, message.id);
        else simulateSend(viewer.userId, message.id);
        emailed = true;
      } catch (error) {
        emailError = (error as Error).message; // staffing is already applied: say the email failed instead of hiding the success
      }
    }
  }
  audit(viewer.userId, 'proposal.info', id, { sendInfo, emailed });
  return { assigned: lines.length, emailed, emailError };
}
