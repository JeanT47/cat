/**
 * Assigns people to the roles of won deals, the way a staffing manager would:
 * deals are handled in start order and each role gets one of the best available people.
 * Some roles stay empty and a few picks are deliberately not the best, so the demo has gaps to find.
 */
import { buildIndex } from '../domain/index';
import { peakAllocation, scoreMatch } from '../domain/match';
import { addDays } from '../domain/dates';
import { TODAY } from './config';
import type { Random } from './random';
import type { Assignment, Deal, DealRole, Person, Snapshot } from '../domain/types';
import type { DealBundle } from './deals';

/** Probability that a role gets filled, by situation of the deal. */
const FILL_RATE = { started: 0.99, startingSoon: 0.9, later: 0.62 };
const MIN_MATCH = 40;
const FALLBACK_MIN_MATCH = 30;

function fillProbability(deal: Deal): number {
  if (deal.start <= TODAY) return FILL_RATE.started;
  return deal.start <= addDays(TODAY, 60) ? FILL_RATE.startingSoon : FILL_RATE.later;
}

export function assignPeople(rnd: Random, base: Omit<Snapshot, 'assignments' | 'roles' | 'deals'>, bundles: DealBundle[]): Assignment[] {
  const won = bundles.filter((b) => ['signed', 'active', 'completed'].includes(b.deal.status)).sort((a, b) => a.deal.start.localeCompare(b.deal.start));
  const assignments: Assignment[] = [];
  const snapshot: Snapshot = { ...base, deals: bundles.map((b) => b.deal), roles: bundles.flatMap((b) => b.roles), assignments };
  const ix = buildIndex(snapshot);

  for (const { deal, roles } of won) {
    for (const role of roles) {
      if (!rnd.chance(fillProbability(deal))) continue;
      const person = choosePerson(rnd, ix.snapshot.people, role, deal, ix);
      if (!person) continue;
      const assignment: Assignment = {
        id: `a${String(assignments.length + 1).padStart(4, '0')}`,
        personId: person.id,
        dealRoleId: role.id,
        start: deal.start,
        end: deal.end,
        allocationPct: Math.round(role.fte * 100),
      };
      assignments.push(assignment);
      // Keep the lookup tables in step with the new assignment.
      pushTo(ix.assignmentsByPerson, person.id, assignment);
      pushTo(ix.assignmentsByRole, role.id, assignment);
    }
  }
  return assignments;
}

function pushTo<T>(map: Map<string, T[]>, key: string, item: T): void {
  const list = map.get(key);
  if (list) list.push(item);
  else map.set(key, [item]);
}

function choosePerson(rnd: Random, people: Person[], role: DealRole, deal: Deal, ix: ReturnType<typeof buildIndex>): Person | undefined {
  const period = { start: deal.start, end: deal.end };
  const needed = Math.round(role.fte * 100);
  const free = people.filter((p) => peakAllocation(ix, p.id, period) + needed <= 100);
  const rank = (pool: Person[], minTotal: number) =>
    pool
      .map((person) => ({ person, total: scoreMatch(ix, person, role, deal, period).total }))
      .filter((c) => c.total >= minTotal)
      .sort((a, b) => b.total - a.total);
  // First choice: people who have the skill. If nobody does, a close-enough person without it (a weak match to watch).
  let candidates = rank(free.filter((p) => (p.skills[role.skillId] ?? 0) >= 1), MIN_MATCH);
  if (candidates.length === 0) candidates = rank(free, FALLBACK_MIN_MATCH);
  if (candidates.length === 0) return undefined;
  // Usually the best candidate; sometimes the second or third (imperfect real-life staffing).
  const index = rnd.chance(0.7) ? 0 : Math.min(candidates.length - 1, rnd.int(1, 3));
  return candidates[index].person;
}
