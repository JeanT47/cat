/**
 * The tools the assistant can call. Each one is a small wrapper over the same functions the pages use,
 * and each one checks the caller's rights, so the assistant can never see more than the person asking.
 * Tools never change staffing. They can prepare things for a human to confirm: a proposal (`create_staffing_request`, confirmed in the Inbox),
 * a draft plan (`prepare_staffing_plan`, applied on its page) and a draft email (`draft_email`, sent from the Outbox).
 * Every result carries a `link` so the assistant can point the user to the page.
 */
import { getIndex } from '@/db/repository';
import { saveDraft, saveProposedChange } from '@/db/store';
import type { Viewer } from '@/domain/alerts/engine';
import { addDays, quarterOf } from '@/domain/dates';
import { rollOffs } from '@/domain/forecast';
import { rankCandidates } from '@/domain/match';
import { revenueFigures, isPipeline, isSigned } from '@/domain/revenue';
import { staffingFigures } from '@/domain/staffing';
import type { Role } from '@/domain/types';
import { alertsFor } from '@/services/alerts';
import { buildBriefing } from '@/services/briefing';
import { draftForDeal } from '@/services/email';
import { closenessFor, embeddingsConfigured, searchByMeaning } from '@/services/embeddings';
import { createPlan } from '@/services/plans';
import { createForPlan } from '@/services/proposals';
import { canSeeCost, canSeeDealValue, isAvailable, visibleDeals, visiblePeople } from '@/services/rights';
import type { ToolSpec } from './mistral';

interface Tool extends ToolSpec {
  roles: Role[];
  run(args: Record<string, unknown>, viewer: Viewer): unknown | Promise<unknown>;
}

const ALL: Role[] = ['account_lead', 'staffing_manager', 'leadership'];
const MANAGERS: Role[] = ['staffing_manager', 'leadership'];
const MAX_ROWS = 15;

const str = (v: unknown): string | undefined => (typeof v === 'string' && v ? v : undefined);
const text = (name: string, description: string) => ({ [name]: { type: 'string', description } });

const TOOLS: Tool[] = [
  {
    name: 'get_my_deals',
    description: 'Deals the user is allowed to see, with status, dates, number of open roles (and value when allowed).',
    parameters: { type: 'object', properties: {} },
    roles: ALL,
    run(_args, viewer) {
      const ix = getIndex();
      return visibleDeals(ix, viewer).filter((d) => d.status !== 'completed' && d.status !== 'lost').slice(0, 40).map((d) => ({
        id: d.id, name: d.name, link: `/deals/${d.id}`, status: d.status, start: d.start, end: d.end,
        openRoles: (ix.rolesByDeal.get(d.id) ?? []).filter((r) => (ix.assignmentsByRole.get(r.id) ?? []).length === 0).length,
        valueUsd: canSeeDealValue(viewer, d) ? d.valueUsd : undefined,
      }));
    },
  },
  {
    name: 'find_candidates',
    description: 'Best people for the open roles of a deal (or one role), with match score and reasons.',
    parameters: { type: 'object', properties: { ...text('dealId', 'Deal id'), ...text('roleId', 'Optional role id') }, required: ['dealId'] },
    roles: ALL,
    run(args, viewer) {
      const ix = getIndex();
      const deal = visibleDeals(ix, viewer).find((d) => d.id === str(args.dealId));
      if (!deal) return { error: 'Unknown deal, or you do not have access to it.' };
      const today = ix.snapshot.today;
      const period = { start: deal.start > today ? deal.start : today, end: deal.end };
      const pool = visiblePeople(ix, viewer);
      const roles = (ix.rolesByDeal.get(deal.id) ?? []).filter((r) => (!args.roleId || r.id === args.roleId) && (ix.assignmentsByRole.get(r.id) ?? []).length === 0);
      return roles.slice(0, 8).map((role) => ({
        roleId: role.id, role: `${role.seniority} ${ix.skill.get(role.skillId)?.name}`,
        candidates: rankCandidates(ix, role, deal, pool, period, Math.round(role.fte * 100), 4, closenessFor(role)).map((c) => ({
          personId: c.person.id, link: `/people/${c.person.id}`, name: c.person.name, location: ix.location.get(c.person.locationId)?.name, matchScore: c.match.total, notes: c.match.notes,
        })),
      }));
    },
  },
  {
    name: 'list_available_people',
    description: 'People with free capacity now or soon. Optional filters: skill id, location id.',
    parameters: { type: 'object', properties: { ...text('skillId', 'Skill id'), ...text('locationId', 'Location id') } },
    roles: ALL,
    run(args, viewer) {
      const ix = getIndex();
      return visiblePeople(ix, viewer)
        .filter((p) => isAvailable(ix, p) && (!args.skillId || (p.skills[str(args.skillId) ?? ''] ?? 0) >= 3) && (!args.locationId || p.locationId === args.locationId))
        .slice(0, MAX_ROWS * 2)
        .map((p) => ({ id: p.id, name: p.name, link: `/people/${p.id}`, location: ix.location.get(p.locationId)?.name, function: p.fn, seniority: p.seniority }));
    },
  },
  {
    name: 'get_rolloffs',
    description: 'Deals ending in the next N days (default 60) with extension probability and people who will come back to the bench.',
    parameters: { type: 'object', properties: { days: { type: 'number' } } },
    roles: ALL,
    run(args, viewer) {
      const ix = getIndex();
      const today = ix.snapshot.today;
      const mine = new Set(visibleDeals(ix, viewer).map((d) => d.id));
      const location = viewer.role === 'staffing_manager' ? viewer.locationId : undefined;
      return rollOffs(ix, today, addDays(today, Number(args.days) || 60), location).filter((r) => mine.has(r.deal.id)).slice(0, MAX_ROWS).map((r) => ({
        deal: r.deal.name, link: `/deals/${r.deal.id}`, end: r.end, people: r.people.length, extensionProbability: r.extensionProbability, reasons: r.reasons,
      }));
    },
  },
  {
    name: 'get_pipeline',
    description: 'Deals not signed yet, with signing probability and start date.',
    parameters: { type: 'object', properties: {} },
    roles: ALL,
    run(_args, viewer) {
      const ix = getIndex();
      return visibleDeals(ix, viewer).filter(isPipeline).slice(0, 30).map((d) => ({ id: d.id, name: d.name, link: `/deals/${d.id}`, status: d.status, probability: d.probability, start: d.start, roles: (ix.rolesByDeal.get(d.id) ?? []).length }));
    },
  },
  {
    name: 'get_kpis',
    description: 'Staffing rate for the current quarter (own location for a staffing manager); revenue and margin for Leadership only.',
    parameters: { type: 'object', properties: {} },
    roles: MANAGERS,
    run(_args, viewer) {
      const ix = getIndex();
      const period = quarterOf(ix.snapshot.today);
      const people = viewer.role === 'staffing_manager' ? ix.snapshot.people.filter((p) => p.locationId === viewer.locationId) : ix.snapshot.people;
      const staffing = staffingFigures(ix, people, period);
      const result: Record<string, unknown> = { period, staffingRate: Math.round(staffing.rate * 100), benchDays: Math.round(staffing.bench) };
      if (canSeeCost(viewer)) {
        const figures = revenueFigures(ix, ix.snapshot.deals.filter(isSigned), period);
        Object.assign(result, { revenueUsd: Math.round(figures.revenue), marginPct: Math.round(figures.marginPct * 100), averageDailyRate: Math.round(figures.avgRate) });
      }
      return result;
    },
  },
  {
    name: 'get_alerts',
    description: 'Open alerts of the user, most severe first.',
    parameters: { type: 'object', properties: {} },
    roles: ALL,
    run(_args, viewer) {
      return alertsFor(viewer).slice(0, MAX_ROWS).map((a) => ({ severity: a.severity, title: a.title, detail: a.detail, suggestion: a.suggestion, link: a.link ?? '/alerts' }));
    },
  },
  {
    name: 'search',
    description: 'Find deals and people by (part of) their name. Use it to get the id and link of something the user named.',
    parameters: { type: 'object', properties: { ...text('query', 'Part of a deal, client or person name') }, required: ['query'] },
    roles: ALL,
    run(args, viewer) {
      const ix = getIndex();
      const q = (str(args.query) ?? '').toLowerCase();
      if (q.length < 2) return { error: 'Give at least two letters.' };
      const deals = visibleDeals(ix, viewer).filter((d) => d.name.toLowerCase().includes(q)).slice(0, 8)
        .map((d) => ({ type: 'deal', id: d.id, name: d.name, status: d.status, link: `/deals/${d.id}` }));
      const people = visiblePeople(ix, viewer).filter((p) => p.name.toLowerCase().includes(q)).slice(0, 8)
        .map((p) => ({ type: 'person', id: p.id, name: p.name, location: ix.location.get(p.locationId)?.name, link: `/people/${p.id}` }));
      return [...deals, ...people];
    },
  },
  {
    name: 'search_by_meaning',
    description: 'Find people or missions by what they are about, not by name: for example "someone who has built document extraction for banks". Use it when the user describes a profile or a mission. Returns the closest first.',
    parameters: { type: 'object', properties: { ...text('query', 'What to look for, in a sentence'), type: { type: 'string', enum: ['people', 'missions'] } }, required: ['query', 'type'] },
    roles: ALL,
    async run(args, viewer) {
      const query = (str(args.query) ?? '').trim();
      if (query.length < 3) return { error: 'Describe what you are looking for in a few words.' };
      if (!embeddingsConfigured()) return { error: 'Search by meaning is not configured.' };
      const ix = getIndex();
      const type = args.type === 'missions' ? 'missions' : 'people';
      const hits = await searchByMeaning(viewer, query.slice(0, 300), type);
      if (hits.length === 0) return { error: 'Nothing is indexed yet: ask Leadership to update the search index on the Connectors page.' };
      return hits.map((h) => {
        if (h.type === 'person') {
          const p = ix.person.get(h.id);
          return { type: 'person', id: h.id, name: p?.name, function: p?.fn, seniority: p?.seniority, location: ix.location.get(p?.locationId ?? '')?.name, link: `/people/${h.id}` };
        }
        const d = ix.deal.get(h.id);
        return { type: 'deal', id: h.id, name: d?.name, status: d?.status, link: `/deals/${h.id}` };
      });
    },
  },
  {
    name: 'get_deal',
    description: 'One deal: status, dates, roles, who is assigned, which roles are open (value only when allowed).',
    parameters: { type: 'object', properties: { ...text('dealId', 'Deal id') }, required: ['dealId'] },
    roles: ALL,
    run(args, viewer) {
      const ix = getIndex();
      const deal = visibleDeals(ix, viewer).find((d) => d.id === str(args.dealId));
      if (!deal) return { error: 'Unknown deal, or you do not have access to it.' };
      return {
        id: deal.id, name: deal.name, link: `/deals/${deal.id}`, status: deal.status, start: deal.start, end: deal.end, mode: deal.mode,
        valueUsd: canSeeDealValue(viewer, deal) ? deal.valueUsd : undefined,
        roles: (ix.rolesByDeal.get(deal.id) ?? []).map((r) => ({
          roleId: r.id, role: `${r.seniority} ${ix.skill.get(r.skillId)?.name}`,
          people: (ix.assignmentsByRole.get(r.id) ?? []).map((a) => ({ name: ix.person.get(a.personId)?.name, link: `/people/${a.personId}`, until: a.end })),
        })),
      };
    },
  },
  {
    name: 'get_person',
    description: 'One person: location, function, seniority, skills, current assignments.',
    parameters: { type: 'object', properties: { ...text('personId', 'Person id') }, required: ['personId'] },
    roles: ALL,
    run(args, viewer) {
      const ix = getIndex();
      const person = visiblePeople(ix, viewer).find((p) => p.id === str(args.personId));
      if (!person) return { error: 'Unknown person, or you do not have access to them.' };
      return {
        id: person.id, name: person.name, link: `/people/${person.id}`, location: ix.location.get(person.locationId)?.name, function: person.fn, seniority: person.seniority,
        skills: Object.entries(person.skills).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([id, level]) => `${ix.skill.get(id)?.name} (${level}/5)`),
        assignments: (ix.assignmentsByPerson.get(person.id) ?? []).filter((a) => a.end >= ix.snapshot.today).map((a) => {
          const role = ix.role.get(a.dealRoleId);
          const deal = role && ix.deal.get(role.dealId);
          return { deal: deal?.name, link: deal && `/deals/${deal.id}`, until: a.end, allocationPct: a.allocationPct };
        }),
      };
    },
  },
  {
    name: 'get_briefing',
    description: 'The most important items for this user today, each with the page to open.',
    parameters: { type: 'object', properties: {} },
    roles: ALL,
    run: (_args, viewer) => buildBriefing(viewer).items.map((i) => ({ severity: i.severity, title: i.title, detail: i.detail, link: i.href })),
  },
  {
    name: 'prepare_staffing_plan',
    description: 'Prepare a draft staffing plan for a signed deal. It assigns nobody. The app shows it under your answer as a card with Apply and Share buttons: tell the user to review the card, never say it is applied.',
    parameters: { type: 'object', properties: { ...text('dealId', 'Deal id') }, required: ['dealId'] },
    roles: MANAGERS,
    run(args, viewer) {
      const dealId = str(args.dealId) ?? '';
      if (!visibleDeals(getIndex(), viewer).some((d) => d.id === dealId)) return { error: 'Unknown deal.' };
      const plan = createPlan(viewer, dealId);
      const proposal = createForPlan(viewer, plan.id);
      return { planId: plan.id, proposalId: proposal.id, link: `/validations/${proposal.id}`, lines: plan.plan.length, note: 'Draft only: nothing is assigned until the user clicks Apply on the card (or the page at the link), alone or after colleagues validated it.' };
    },
  },
  {
    name: 'draft_email',
    description: 'Write a draft email about a deal to its account lead, with the best candidates. It is only saved as a draft: give the user the link.',
    parameters: { type: 'object', properties: { ...text('dealId', 'Deal id') }, required: ['dealId'] },
    roles: MANAGERS,
    run(args, viewer) {
      const draft = draftForDeal(viewer, str(args.dealId) ?? '');
      if (!draft) return { error: 'Unknown deal.' };
      const message = saveDraft(viewer.userId, draft.to, draft.subject, draft.body);
      return { messageId: message.id, link: `/outbox/${message.id}`, subject: draft.subject, note: 'Draft only: nothing is sent until the user sends it from the Outbox.' };
    },
  },
  {
    name: 'create_staffing_request',
    description: 'Propose a request for people from another location. It is only a proposal: the user must confirm it in the Inbox.',
    parameters: {
      type: 'object',
      properties: {
        ...text('dealId', 'Deal id'), ...text('locationId', 'Location asked'), ...text('description', 'What is needed'),
        ...text('skillId', 'Skill id'), ...text('seniority', 'junior, mid, senior, manager or partner'),
        ...text('personId', 'A specific person asked for (optional)'), ...text('replacesPersonId', 'Somebody already on the deal to replace (optional)'),
        allocationPct: { type: 'number' }, ...text('start', 'YYYY-MM-DD'), ...text('end', 'YYYY-MM-DD'),
      },
      required: ['dealId', 'locationId', 'description', 'start', 'end'],
    },
    roles: ALL,
    run(args, viewer) {
      const change = saveProposedChange('assistant', `Proposed by the assistant for ${viewer.userId}`, { type: 'staffing_request', requestedBy: viewer.userId, ...args, allocationPct: Number(args.allocationPct) || 100 });
      return { status: 'proposed', note: `Waiting for the user to confirm in the Inbox (change ${change.id}).` };
    },
  },
];

/** The tools a role is allowed to use. */
export const toolsFor =(role: Role): Tool[] => TOOLS.filter((t) => t.roles.includes(role));
/** Names of the tools a role is allowed to use. */
export const toolNames =(role: Role): string[] => toolsFor(role).map((t) => t.name);

/** Runs a tool for a viewer. Returns `{ error }` instead of throwing when the role may not use it or the tool fails. */
export function runTool(name: string, args: Record<string, unknown>, viewer: Viewer): unknown | Promise<unknown> {
  const tool = toolsFor(viewer.role).find((t) => t.name === name);
  if (!tool) return { error: `You are not allowed to use ${name}.` };
  try {
    const result = tool.run(args, viewer);
    // A tool that talks to a model answers later; its failure becomes an error answer too.
    return result instanceof Promise ? result.catch((error: Error) => ({ error: error.message })) : result;
  } catch (error) {
    return { error: (error as Error).message };
  }
}
