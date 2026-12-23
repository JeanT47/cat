/**
 * Planted scenarios (docs/04, section 9): small, explicit edits that make the demo tell a story.
 * Each function documents the story it plants.
 */
import { buildIndex } from '../domain/index';
import { peakAllocation } from '../domain/match';
import { addDays } from '../domain/dates';
import { BASE_DAILY_RATE, TODAY } from './config';
import { recomputeTotals } from './deals';
import { SCARCE_SKILL } from './reference';
import type { Random } from './random';
import type { Assignment, Deal, DealRole, Person, Snapshot } from '../domain/types';

export interface Data {
  people: Person[];
  deals: Deal[];
  roles: DealRole[];
  assignments: Assignment[];
}

const isOpenNow = (d: Deal) => d.status === 'active' && d.end > addDays(TODAY, 60);

/** Story 2: one person is over-allocated (150%) for the whole of a deal. */
export function plantOverAllocation(rnd: Random, data: Data): void {
  const deal = rnd.pick(data.deals.filter((d) => d.status === 'active'));
  const role = data.roles.find((r) => r.dealId === deal.id);
  const busy = data.assignments.find((a) => a.start <= TODAY && a.end >= TODAY && a.allocationPct === 100 && a.end > addDays(TODAY, 30));
  if (!role || !busy) return;
  data.assignments.push({
    id: `a-planted-over`, personId: busy.personId, dealRoleId: role.id,
    start: addDays(TODAY, -7), end: addDays(TODAY, 40), allocationPct: 50,
  });
}

/** Story 1: a clearly bad match (wrong skill and seniority) on an active assignment. */
export function plantBadMatch(rnd: Random, data: Data): void {
  const ix = buildIndex({ ...emptySnapshot(), ...data });
  const target = rnd.shuffle(data.assignments.filter((a) => a.start <= TODAY && a.end > addDays(TODAY, 30)))[0];
  const role = data.roles.find((r) => r.id === target.dealRoleId);
  if (!role) return;
  const period = { start: target.start, end: target.end };
  const wrongPerson = data.people.find(
    (p) => !(role.skillId in p.skills) && p.seniority === 'junior' && role.seniority !== 'junior' && peakAllocation(ix, p.id, period) === 0,
  );
  if (wrongPerson) target.personId = wrongPerson.id;
}

/**
 * Story 3: a cluster of roll-offs. Several active deals staffed mostly from London end within six weeks.
 * Returns the people who roll off, used by story 5.
 */
export function plantRollOffCluster(data: Data): Person[] {
  const londoners = new Set(data.people.filter((p) => p.locationId === 'london').map((p) => p.id));
  const dealOfRole = new Map(data.roles.map((r) => [r.id, r.dealId]));
  const londonShare = (deal: Deal) => {
    const own = data.assignments.filter((a) => dealOfRole.get(a.dealRoleId) === deal.id);
    return own.length ? own.filter((a) => londoners.has(a.personId)).length / own.length : 0;
  };
  const chosen = data.deals.filter(isOpenNow).sort((a, b) => londonShare(b) - londonShare(a)).slice(0, 7);
  const rolling: Person[] = [];
  chosen.forEach((deal, i) => {
    const newEnd = addDays(TODAY, 14 + i * 5);
    deal.end = newEnd;
    recomputeTotals(deal, data.roles.filter((r) => r.dealId === deal.id));
    for (const a of data.assignments) {
      if (dealOfRole.get(a.dealRoleId) !== deal.id) continue;
      a.end = newEnd;
      const person = data.people.find((p) => p.id === a.personId);
      if (person) rolling.push(person);
    }
  });
  return rolling;
}

/** Story 5: a pipeline deal in negotiation asks for exactly the skills of people about to roll off. */
export function plantPerfectFitPipeline(data: Data, rolling: Person[]): void {
  const deal = data.deals.find((d) => d.status === 'negotiation');
  if (!deal || rolling.length < 3) return;
  deal.start = addDays(TODAY, 45);
  deal.end = addDays(TODAY, 45 + 150);
  data.roles = data.roles.filter((r) => r.dealId !== deal.id);
  rolling.slice(0, 4).forEach((p, i) => {
    const [skillId, level] = Object.entries(p.skills).sort((a, b) => b[1] - a[1])[0];
    data.roles.push({
      id: `${deal.id}-fit${i + 1}`, dealId: deal.id, seniority: p.seniority, skillId, minLevel: Math.min(level, 3), fte: 1, dailyRate: BASE_DAILY_RATE[p.seniority], onSiteDaysPerWeek: 0,
    });
  });
  recomputeTotals(deal, data.roles.filter((r) => r.dealId === deal.id));
}

/** Story 6: demand for on-prem LLM deployment (a scarce skill) grows over the next months. */
export function plantSkillShortage(rnd: Random, data: Data): void {
  const future = data.deals.filter((d) => d.start > TODAY && d.status !== 'lost');
  for (const deal of rnd.shuffle(future).slice(0, 8)) {
    const role = data.roles.find((r) => r.dealId === deal.id && r.seniority !== 'manager' && r.seniority !== 'partner');
    if (!role) continue;
    role.skillId = SCARCE_SKILL;
    role.minLevel = 3;
    role.seniority = 'senior';
    data.assignments = data.assignments.filter((a) => a.dealRoleId !== role.id); // the shortage means nobody is there yet
  }
}

function emptySnapshot(): Omit<Snapshot, 'people' | 'deals' | 'roles' | 'assignments'> {
  return { today: TODAY, locations: [], skills: [], sectors: [], clients: [], absences: [], travel: [], targets: [], users: [] };
}

/** Story 4: Singapore is under-staffed, some of its current and future assignments are gone. */
export function plantLowStaffingLocation(rnd: Random, data: Data): void {
  const singapore = new Set(data.people.filter((p) => p.locationId === 'singapore').map((p) => p.id));
  data.assignments = data.assignments.filter((a) => !(singapore.has(a.personId) && a.end >= TODAY && rnd.chance(0.15)));
}
