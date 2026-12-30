/**
 * Matching cards (doc 16): for a signed deal, each open role with its best candidates, to be answered Go or No go one card at a time.
 * Only people who may change staffing use it (staffing managers and Leadership). A manager sees candidates of their own location.
 * A card shows what the rules already show on the deal page: nothing about cost, rate or deal value.
 * Go answers become a draft plan with its proposal (Apply or Share, see `proposals.ts`); a swipe never changes staffing by itself.
 */
import { getIndex } from '@/db/repository';
import { listMatchDecisions, savePlan, saveMatchDecision, type StaffingPlan } from '@/db/store';
import type { Viewer } from '@/domain/alerts/engine';
import { allocationOnDay } from '@/domain/capacity';
import { isNoGoReason } from '@/domain/matching';
import { rankCandidates } from '@/domain/match';
import { isSigned } from '@/domain/revenue';
import { closenessFor } from './embeddings';
import { candidatePool } from './plans';
import { createForPlan } from './proposals';
import { visibleDeals } from './rights';

const CANDIDATES_PER_ROLE = 5;

export interface MatchCandidate {
  personId: string;
  name: string;
  profile: string;
  where: string;
  freePct: number;
  score: number;
  skills: string[];
  sectorYears: number;
  reasons: string[];
  parts: { label: string; value: number }[];
}

export interface MatchRole {
  roleId: string;
  title: string;
  detail: string;
  candidates: MatchCandidate[];
}

export interface MatchDeck {
  dealId: string;
  dealName: string;
  mission: string;
  roles: MatchRole[];
}

const PART_LABEL: Record<string, string> = { skill: 'Skill', seniority: 'Seniority', sector: 'Sector', location: 'Place', availability: 'Availability' };

function assertMayStaff(viewer: Viewer): void {
  if (viewer.role === 'account_lead') throw new Error('Only a staffing manager or Leadership picks people.');
}

/** Signed deals that have not ended, with roles that nobody fills yet, soonest start first. */
export function dealsToMatch(viewer: Viewer): { id: string; name: string; start: string; openRoles: number }[] {
  assertMayStaff(viewer);
  const ix = getIndex();
  return visibleDeals(ix, viewer)
    .filter((d) => isSigned(d) && d.end >= ix.snapshot.today)
    .map((d) => ({ id: d.id, name: d.name, start: d.start, openRoles: (ix.rolesByDeal.get(d.id) ?? []).filter((r) => (ix.assignmentsByRole.get(r.id) ?? []).length === 0).length }))
    .filter((d) => d.openRoles > 0)
    .sort((a, b) => a.start.localeCompare(b.start));
}

/** The cards of one deal: every open role with its best candidates. */
export function deckFor(viewer: Viewer, dealId: string): MatchDeck {
  assertMayStaff(viewer);
  const ix = getIndex();
  const deal = visibleDeals(ix, viewer).find((d) => d.id === dealId);
  if (!deal || !isSigned(deal)) throw new Error('Unknown deal, or not signed yet.');
  const client = ix.client.get(deal.clientId);
  const sectorName = ix.snapshot.sectors.find((s) => s.id === client?.sectorId)?.name;
  const today = ix.snapshot.today;
  const period = { start: deal.start > today ? deal.start : today, end: deal.end };
  const pool = candidatePool(viewer);

  const roles = (ix.rolesByDeal.get(dealId) ?? [])
    .filter((r) => (ix.assignmentsByRole.get(r.id) ?? []).length === 0)
    .map((role): MatchRole => {
      const skill = ix.skill.get(role.skillId)?.name ?? '';
      const ranked = rankCandidates(ix, role, deal, pool, period, Math.round(role.fte * 100), CANDIDATES_PER_ROLE, closenessFor(role));
      return {
        roleId: role.id,
        title: `${role.seniority} ${skill}`,
        detail: `${Math.round(role.fte * 100)}% · level ${role.minLevel}+ · ${role.onSiteDaysPerWeek ? `${role.onSiteDaysPerWeek} days a week on site` : 'remote'}`,
        candidates: ranked.map(({ person, match }) => ({
          personId: person.id,
          name: person.name,
          profile: `${person.seniority} ${person.fn.replace(/_/g, ' ')} · ${person.yearsExperience} years`,
          where: ix.location.get(person.locationId)?.name ?? '',
          freePct: Math.max(0, 100 - allocationOnDay(ix, person.id, period.start)),
          score: match.total,
          skills: Object.entries(person.skills).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([id, level]) => `${ix.skill.get(id)?.name ?? id} ${level}/5`),
          sectorYears: person.sectors[client?.sectorId ?? ''] ?? 0,
          reasons: match.notes,
          parts: Object.entries(match.parts).map(([key, value]) => ({ label: PART_LABEL[key] ?? key, value: Math.round(value) })),
        })),
      };
    });

  return {
    dealId, dealName: deal.name, roles,
    mission: `${client?.name ?? ''}${sectorName ? ` · ${sectorName}` : ''} · ${deal.start} to ${deal.end} · ${deal.mode}${client ? ` · ${client.siteCity}` : ''}`,
  };
}

/** Keeps one answer. A card that is not in the deck of this viewer is refused. */
export function recordAnswer(viewer: Viewer, input: { dealId: string; roleId: string; personId: string; decision: 'go' | 'no_go'; reason?: string }): void {
  assertMayStaff(viewer);
  const ix = getIndex();
  const deck = deckFor(viewer, input.dealId);
  const card = deck.roles.find((r) => r.roleId === input.roleId)?.candidates.find((c) => c.personId === input.personId);
  if (!card) throw new Error('This card is not in the deck any more.');
  if (input.reason && !isNoGoReason(input.reason)) throw new Error('Unknown reason.');
  saveMatchDecision(viewer.userId, ix.snapshot.today, { dealId: input.dealId, roleId: input.roleId, personId: input.personId, decision: input.decision, reason: input.decision === 'no_go' ? input.reason : undefined, score: card.score });
}

/** Turns the Go answers into a draft plan and its proposal (Apply or Share). Every pick must be in the deck and nobody is used twice. */
export function planFromPicks(viewer: Viewer, dealId: string, picks: { roleId: string; personId: string }[]): string {
  assertMayStaff(viewer);
  if (picks.length === 0) throw new Error('No Go answer to turn into a plan.');
  const deck = deckFor(viewer, dealId);
  const peopleUsed = new Set<string>();
  const rolesUsed = new Set<string>();
  const lines: StaffingPlan['plan'] = picks.map((pick) => {
    const card = deck.roles.find((r) => r.roleId === pick.roleId)?.candidates.find((c) => c.personId === pick.personId);
    if (!card) throw new Error('One pick is not in the deck any more.');
    if (peopleUsed.has(pick.personId) || rolesUsed.has(pick.roleId)) throw new Error('A person or a role is used twice.');
    peopleUsed.add(pick.personId);
    rolesUsed.add(pick.roleId);
    return { roleId: pick.roleId, personId: pick.personId, matchScore: card.score, note: `Picked with the matching cards. ${card.reasons.join('; ')}` };
  });
  const plan = savePlan(viewer.userId, dealId, lines);
  return createForPlan(viewer, plan.id).id;
}

/** How many answers were given, for the page (a first look at the memory). */
export function answerCounts(): { go: number; noGo: number } {
  const all = listMatchDecisions();
  return { go: all.filter((d) => d.decision === 'go').length, noGo: all.filter((d) => d.decision === 'no_go').length };
}

