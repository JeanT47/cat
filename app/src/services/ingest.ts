/**
 * Inbox: turn a pasted email or meeting transcript into proposed changes, then let a human accept or reject each one.
 * Nothing is applied by the model: extraction only writes proposals (`proposed_changes`), `acceptChange` applies one.
 *
 * Changes found in a text (all optional, all confirmed one by one):
 *  - deal_update        pipeline or deal moves: signed, lost, new signing probability, start or end date shifted
 *  - contract_extension the client extends a running contract
 *  - absence            somebody will be away (leave, training...)
 *  - staffing_request   somebody is needed from a location
 */
import { z } from 'zod';
import { getIndex } from '@/db/repository';
import {
  addAbsence, createRequest, extendDeal, listProposedChanges, saveProposedChange, setProposedChangeStatus, updateDeal, type ProposedChange,
} from '@/db/store';
import type { Viewer } from '@/domain/alerts/engine';
import { isPipeline, isSigned } from '@/domain/revenue';
import type { ChatModel } from '@/llm/mistral';
import { mistralModel } from '@/llm/mistral';
import { visibleDeals } from './rights';
import { draftDealSigned } from './slack';

const Day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

const Extraction = z.object({
  changes: z.array(z.discriminatedUnion('type', [
    z.object({
      type: z.literal('deal_update'), dealId: z.string(), status: z.enum(['proposal', 'negotiation', 'signed', 'lost']).optional(),
      probability: z.number().min(0).max(1).optional(), start: Day.optional(), end: Day.optional(), evidence: z.string(),
    }),
    z.object({ type: z.literal('contract_extension'), dealId: z.string(), newEnd: Day, evidence: z.string() }),
    z.object({ type: z.literal('absence'), personId: z.string(), start: Day, end: Day, absenceType: z.enum(['leave', 'training', 'sick', 'parental']).default('leave'), evidence: z.string() }),
    z.object({
      type: z.literal('staffing_request'), dealId: z.string(), locationId: z.string(), description: z.string(), allocationPct: z.number().default(100),
      start: Day, end: Day, evidence: z.string(),
    }),
  ])),
});

const MAX_DEALS_IN_PROMPT = 120;
const MAX_PEOPLE_IN_PROMPT = 150;

/** Deals the viewer may see, the people working on them, and the locations: the model may only refer to things that exist. */
function referenceText(viewer: Viewer): string {
  const ix = getIndex();
  const deals = visibleDeals(ix, viewer).filter((d) => d.status !== 'completed' && d.status !== 'lost').slice(0, MAX_DEALS_IN_PROMPT);
  const people = new Set<string>();
  for (const deal of deals) {
    for (const role of ix.rolesByDeal.get(deal.id) ?? []) for (const a of ix.assignmentsByRole.get(role.id) ?? []) people.add(a.personId);
  }
  const dealLines = deals.map((d) => `${d.id} = ${d.name} (${d.status}, ${d.start} to ${d.end})`);
  const peopleLines = [...people].slice(0, MAX_PEOPLE_IN_PROMPT).map((id) => `${id} = ${ix.person.get(id)?.name}`);
  const places = ix.snapshot.locations.map((l) => `${l.id} = ${l.name}`);
  return `Deals:\n${dealLines.join('\n')}\n\nPeople:\n${peopleLines.join('\n')}\n\nLocations:\n${places.join('\n')}\n\nToday is ${ix.snapshot.today}. User: ${viewer.userId}.`;
}

const INSTRUCTIONS =
  'You read a business email or meeting transcript and list the staffing changes it implies. Answer with JSON only:\n' +
  '{"changes":[\n' +
  ' {"type":"deal_update","dealId":"...","status":"signed|lost|negotiation|proposal (optional)","probability":0.7,"start":"YYYY-MM-DD (optional)","end":"YYYY-MM-DD (optional)","evidence":"short quote"},\n' +
  ' {"type":"contract_extension","dealId":"...","newEnd":"YYYY-MM-DD","evidence":"short quote"},\n' +
  ' {"type":"absence","personId":"...","start":"YYYY-MM-DD","end":"YYYY-MM-DD","absenceType":"leave|training|sick|parental","evidence":"short quote"},\n' +
  ' {"type":"staffing_request","dealId":"...","locationId":"...","description":"...","allocationPct":100,"start":"YYYY-MM-DD","end":"YYYY-MM-DD","evidence":"short quote"}]}\n' +
  'Use only ids from the reference list. Only report what the text clearly says; do not guess. If nothing applies, answer {"changes":[]}.';

/** Asks the model for the changes implied by a pasted email or transcript and stores each valid one as a pending proposal. Unknown ids are dropped; nothing is applied. */
export async function extractChanges(viewer: Viewer, kind: 'email' | 'transcript', source: string, model: ChatModel = mistralModel('ingest')): Promise<ProposedChange[]> {
  const reply = await model.complete([
    { role: 'system', content: `${INSTRUCTIONS}\n\n${referenceText(viewer)}` },
    { role: 'user', content: source },
  ], []);

  const json = reply.content.replace(/^```(?:json)?|```$/gm, '').trim();
  let parsed;
  try {
    parsed = Extraction.safeParse(JSON.parse(json));
  } catch {
    throw new Error('The model answer could not be read. Try a shorter text.');
  }
  if (!parsed.success) throw new Error('The model answer could not be understood. Try a shorter text.');

  const ix = getIndex();
  const known = (c: (typeof parsed.data.changes)[number]): boolean => {
    if (c.type === 'absence') return ix.person.has(c.personId);
    if (!ix.deal.has(c.dealId)) return false;
    return c.type !== 'staffing_request' || ix.location.has(c.locationId);
  };
  return parsed.data.changes.filter(known).map((c) => saveProposedChange(kind, source.slice(0, 2000), { ...c, requestedBy: viewer.userId }));
}

/** Title and detail of a proposal, in plain words, for the Inbox page. */
export function describeChange(change: ProposedChange): { title: string; detail: string } {
  const ix = getIndex();
  const e = change.extracted as Record<string, string | number | undefined>;
  const dealName = ix.deal.get(String(e.dealId))?.name ?? String(e.dealId);
  switch (e.type) {
    case 'deal_update': {
      const parts = [e.status && `status becomes ${e.status}`, e.probability !== undefined && `signing chance ${Math.round(Number(e.probability) * 100)}%`, e.start && `starts ${e.start}`, e.end && `ends ${e.end}`].filter(Boolean);
      return { title: `${dealName}: ${parts.join(', ')}`, detail: e.status === 'signed' ? 'Accepting also drafts the "deal signed" Slack message.' : '' };
    }
    case 'contract_extension': return { title: `${dealName}: extend the contract to ${e.newEnd}`, detail: '' };
    case 'absence': return { title: `${ix.person.get(String(e.personId))?.name ?? e.personId} is away from ${e.start} to ${e.end} (${e.absenceType})`, detail: '' };
    case 'staffing_request': return { title: `Request for ${dealName}: ${e.description}`, detail: `${e.start} to ${e.end}, ${e.allocationPct}%, from ${ix.location.get(String(e.locationId))?.name}` };
    default: return { title: 'Unknown proposal', detail: '' };
  }
}

/** Proposals with the given status (default pending). An account lead only sees the ones he created. */
export function changesFor(viewer: Viewer, status: ProposedChange['status'] = 'pending'): ProposedChange[] {
  return listProposedChanges().filter((c) => c.status === status && (viewer.role !== 'account_lead' || c.extracted.requestedBy === viewer.userId));
}

/** A pending proposal the viewer is allowed to decide on (an account lead only on his own). */
function pendingChangeFor(viewer: Viewer, id: string): ProposedChange {
  const change = changesFor(viewer).find((c) => c.id === id);
  if (!change) throw new Error('This proposal does not exist, was already handled, or is not yours.');
  return change;
}

/** Applies a deal update; a pipeline deal that becomes signed also gets its "deal signed" Slack draft. */
function applyDealUpdate(viewer: Viewer, e: Record<string, string | number | undefined>): void {
  const deal = getIndex().deal.get(String(e.dealId));
  if (!deal) throw new Error('Unknown deal');
  const becomesSigned = e.status === 'signed' && isPipeline(deal);
  updateDeal(viewer.userId, deal.id, {
    status: e.status ? String(e.status) : undefined,
    probability: becomesSigned ? 1 : e.probability !== undefined ? Number(e.probability) : undefined,
    start: e.start ? String(e.start) : undefined,
    end: e.end ? String(e.end) : undefined,
  });
  if (becomesSigned && isSigned(getIndex().deal.get(deal.id) ?? deal)) draftDealSigned(viewer.userId, deal.id);
}

/**
 * Applies a pending proposal and marks it accepted. A staffing request can be accepted by its author;
 * every other kind changes shared data and needs a staffing manager or Leadership.
 */
export function acceptChange(viewer: Viewer, id: string): void {
  const change = pendingChangeFor(viewer, id);
  const e = change.extracted as Record<string, string | number | undefined>;
  if (e.type !== 'staffing_request' && viewer.role === 'account_lead') throw new Error('Only a staffing manager or Leadership can accept this kind of change.');

  if (e.type === 'staffing_request') {
    createRequest(String(e.requestedBy ?? viewer.userId), {
      dealId: String(e.dealId), locationId: String(e.locationId), description: String(e.description), skillId: e.skillId ? String(e.skillId) : undefined,
      seniority: e.seniority ? String(e.seniority) : undefined, allocationPct: Number(e.allocationPct) || 100, start: String(e.start), end: String(e.end),
      personId: e.personId ? String(e.personId) : undefined, replacesPersonId: e.replacesPersonId ? String(e.replacesPersonId) : undefined,
    });
  } else if (e.type === 'contract_extension') {
    extendDeal(viewer.userId, String(e.dealId), String(e.newEnd));
  } else if (e.type === 'deal_update') {
    applyDealUpdate(viewer, e);
  } else if (e.type === 'absence') {
    addAbsence(viewer.userId, { personId: String(e.personId), start: String(e.start), end: String(e.end), type: String(e.absenceType ?? 'leave') });
  } else {
    throw new Error('Unknown proposal type');
  }
  setProposedChangeStatus(viewer.userId, id, 'accepted');
}

/** Marks a pending proposal rejected and writes an audit entry; nothing is applied. */
export function rejectChange(viewer: Viewer, id: string): void {
  pendingChangeFor(viewer, id);
  setProposedChangeStatus(viewer.userId, id, 'rejected');
}
