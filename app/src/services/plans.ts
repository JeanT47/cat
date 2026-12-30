/**
 * Draft staffing plans: for each open role of a deal, the best free person and two alternatives.
 * A plan only proposes; nothing changes until a manager applies a line (propose -> confirm -> apply).
 */
import { getIndex } from '@/db/repository';
import { applyAssignment, getPlan, savePlan, setPlanStatus, audit, type StaffingPlan } from '@/db/store';
import { allocationOnDay } from '@/domain/capacity';
import { addDays } from '@/domain/dates';
import { rankCandidates, type Candidate } from '@/domain/match';
import { closenessFor } from './embeddings';
import { isSigned } from '@/domain/revenue';
import type { Role } from '@/domain/types';
import { draftStaffedNotice } from './slack';
import type { Viewer } from '@/domain/alerts/engine';

/** Who a viewer may propose: a staffing manager works with his own location, leadership with everybody. */
export function candidatePool(viewer: Viewer) {
  const people = getIndex().snapshot.people;
  return viewer.role === 'staffing_manager' ? people.filter((p) => p.locationId === viewer.locationId) : people;
}

/** Builds and saves a draft plan for a deal: the best free person from the viewer's pool for each open role, nobody used twice. Changes no assignment. */
export function createPlan(viewer: Viewer, dealId: string): StaffingPlan {
  if (viewer.role === 'account_lead') throw new Error('Only a staffing manager prepares staffing.');
  const ix = getIndex();
  const deal = ix.deal.get(dealId);
  if (!deal) throw new Error('Unknown deal');
  const today = ix.snapshot.today;
  const period = { start: deal.start > today ? deal.start : today, end: deal.end };
  const taken = new Set<string>();
  const lines: StaffingPlan['plan'] = [];
  const open = (ix.rolesByDeal.get(dealId) ?? []).filter((r) => !isSigned(deal) || (ix.assignmentsByRole.get(r.id) ?? []).length === 0);

  for (const role of open) {
    const pool = candidatePool(viewer).filter((p) => !taken.has(p.id));
    const best: Candidate | undefined = rankCandidates(ix, role, deal, pool, period, Math.round(role.fte * 100), 1, closenessFor(role))[0];
    if (best) taken.add(best.person.id);
    lines.push({
      roleId: role.id,
      personId: best?.person.id,
      matchScore: best?.match.total,
      note: best ? best.match.notes.join('; ') : 'Nobody free with enough match in your perimeter',
    });
  }
  return savePlan(viewer.userId, dealId, lines);
}

const CAN_APPLY: Role[] = ['staffing_manager', 'leadership'];

/** Checks that one line of a plan can be applied now, and returns what it needs. Throws a readable reason when it cannot. */
export function checkPlanLine(viewer: Viewer, planId: string, roleId: string, personId: string) {
  if (!CAN_APPLY.includes(viewer.role)) throw new Error('Only a staffing manager can change staffing.');
  const ix = getIndex();
  const plan = getPlan(planId);
  const role = ix.role.get(roleId);
  const deal = role && ix.deal.get(role.dealId);
  const person = ix.person.get(personId);
  if (!plan || !role || !deal || !person) throw new Error('Unknown plan, role or person');
  if (role.dealId !== plan.dealId) throw new Error('This role does not belong to the plan.');
  if (!isSigned(deal)) throw new Error('The deal is not signed yet: staffing cannot be applied.');
  if (viewer.role === 'staffing_manager' && person.locationId !== viewer.locationId) {
    throw new Error('A staffing manager allocates people of his own location. Send a request to the other location instead.');
  }
  if ((ix.assignmentsByRole.get(roleId) ?? []).length > 0) throw new Error(`${person.name}: the role "${role.seniority} ${ix.skill.get(role.skillId)?.name}" already has somebody.`);
  const startDay = deal.start > ix.snapshot.today ? deal.start : ix.snapshot.today;
  if (allocationOnDay(ix, personId, startDay) + Math.round(role.fte * 100) > 100) throw new Error(`${person.name} is no longer free from ${startDay}.`);
  return { plan, role, deal, person };
}

/** Applies one line of a plan after the user confirmed it. */
export function applyPlanLine(viewer: Viewer, planId: string, roleId: string, personId: string): void {
  const { plan, role, deal } = checkPlanLine(viewer, planId, roleId, personId);
  const ix = getIndex();
  const today = ix.snapshot.today;
  const start = deal.start > today ? deal.start : today;
  const assignment = { personId, dealRoleId: roleId, start: start > deal.end ? deal.end : start, end: deal.end, allocationPct: Math.round(role.fte * 100) };
  applyAssignment(viewer.userId, assignment);
  draftStaffedNotice(viewer.userId, { personId, roleId, start: assignment.start, end: assignment.end, allocationPct: assignment.allocationPct });
  audit(viewer.userId, 'plan.apply-line', planId, { roleId, personId });
  const allFilled = plan.plan.every((line) => (getIndex().assignmentsByRole.get(line.roleId) ?? []).length > 0);
  if (allFilled) setPlanStatus(planId, 'applied');
}

export const planPeriodEnd =(start: string, days: number): string => addDays(start, days);
