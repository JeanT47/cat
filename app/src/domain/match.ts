/**
 * Match score: how well a person fits a role (docs/02, section 5.2).
 * Rules-based and explainable: every component is returned with its own 0-100 score.
 */
import { percentileRank } from './semantic';
import { overlapHours, estimatedTravelHours } from './timezone';
import { SENIORITIES } from './types';
import type { Index } from './index';
import type { Deal, DealRole, IsoDate, Period, Person } from './types';

/** Weight of each component in the total (they add up to 100). */
const MATCH_WEIGHTS = { skill: 40, seniority: 20, sector: 15, location: 15, availability: 10 } as const;

export type MatchComponent = keyof typeof MATCH_WEIGHTS;

/**
 * Share of the total given to "how close the profile is to the mission in meaning" when that information exists.
 * Small on purpose: the exact skill, seniority, sector, place and availability stay what decides.
 */
const MEANING_WEIGHT = 0.15;

export interface MatchResult {
  total: number; // 0-100
  parts: Record<MatchComponent, number>; // each 0-100
  /** Closeness of the profile to the mission among the people compared, 0-100. Only present when vectors exist. */
  meaning?: number;
  /** Human-readable reasons, ready for the UI and for the assistant. */
  notes: string[];
}

function skillScore(person: Person, role: DealRole): number {
  const level = person.skills[role.skillId] ?? 0;
  if (level === 0) return 0;
  if (level >= role.minLevel) return Math.min(100, 85 + (level - role.minLevel) * 7.5);
  return Math.round((level / role.minLevel) * 70);
}

function seniorityScore(person: Person, role: DealRole): number {
  const gap = Math.abs(SENIORITIES.indexOf(person.seniority) - SENIORITIES.indexOf(role.seniority));
  return [100, 60, 25, 0, 0][gap];
}

function sectorScore(person: Person, sectorId: string): number {
  const years = person.sectors[sectorId] ?? 0;
  if (years >= 3) return 100;
  if (years >= 1) return 65;
  return 20;
}

/** Remote work needs time-zone overlap; on-site work needs a short trip. */
function locationScore(ix: Index, person: Person, role: DealRole, deal: Deal, day: IsoDate): number {
  const home = ix.location.get(person.locationId);
  const client = ix.client.get(deal.clientId);
  if (!home || !client) return 50;
  const overlapScore = Math.min(100, (overlapHours(home.tz, client.siteTz, day) / 6) * 100);
  const trip = estimatedTravelHours(home.lat, home.lon, client.siteLat, client.siteLon);
  const travelScore = trip <= 2 ? 100 : Math.max(20, 100 - ((trip - 2) / 10) * 80);
  const onSiteShare = deal.mode === 'remote' ? 0 : deal.mode === 'on-site' ? 1 : role.onSiteDaysPerWeek / 5;
  return Math.round(overlapScore * (1 - onSiteShare) + travelScore * onSiteShare);
}

/** Highest allocation (percent of capacity) the person has at any moment of the period. */
export function peakAllocation(ix: Index, personId: string, period: Period): number {
  const assignments = ix.assignmentsByPerson.get(personId) ?? [];
  const checkpoints = [period.start, ...assignments.map((a) => a.start).filter((d) => d >= period.start && d <= period.end)];
  let peak = 0;
  for (const day of checkpoints) {
    let pct = 0;
    for (const a of assignments) if (a.start <= day && day <= a.end) pct += a.allocationPct;
    peak = Math.max(peak, pct);
  }
  return peak;
}

/**
 * Scores how well a person fits a role: five parts (skill, seniority, sector, location, availability), each 0-100,
 * combined with MATCH_WEIGHTS into a total 0-100. Without `period`, availability counts as 100 and the start date of the deal is used.
 */
export function scoreMatch(ix: Index, person: Person, role: DealRole, deal: Deal, period?: Period, meaning?: number): MatchResult {
  const day = period?.start ?? deal.start;
  const parts: Record<MatchComponent, number> = {
    skill: skillScore(person, role),
    seniority: seniorityScore(person, role),
    sector: sectorScore(person, ix.client.get(deal.clientId)?.sectorId ?? ''),
    location: locationScore(ix, person, role, deal, day),
    availability: period ? Math.max(0, 100 - peakAllocation(ix, person.id, period)) : 100,
  };
  const total = Math.round(
    (Object.keys(MATCH_WEIGHTS) as MatchComponent[]).reduce((sum, k) => sum + MATCH_WEIGHTS[k] * parts[k], 0) / 100,
  );
  const notes = explain(ix, person, role, parts);
  if (meaning === undefined) return { total, parts, notes };
  if (meaning >= 80) notes.push('Profile very close to the mission');
  else if (meaning <= 20) notes.push('Profile far from the mission');
  return { total: Math.round(total * (1 - MEANING_WEIGHT) + meaning * MEANING_WEIGHT), parts, meaning, notes };
}

function explain(ix: Index, person: Person, role: DealRole, parts: Record<MatchComponent, number>): string[] {
  const skillName = ix.skill.get(role.skillId)?.name ?? role.skillId;
  const level = person.skills[role.skillId] ?? 0;
  const notes: string[] = [];
  notes.push(level === 0 ? `No ${skillName} skill` : `${skillName} level ${level} (needs ${role.minLevel})`);
  if (parts.seniority < 100) notes.push(`${person.seniority} for a ${role.seniority} role`);
  if (parts.sector <= 20) notes.push('No experience in the client sector');
  if (parts.location < 50) notes.push('Poor time-zone overlap or long trip');
  if (parts.availability < 100) notes.push('Not fully available in the period');
  return notes;
}

export interface Candidate {
  person: Person;
  match: MatchResult;
}

/**
 * Best people for a role, best first. `people` is the pool allowed to be proposed.
 * `closeness` (person id -> cosine between the profile and the role) is optional: when given, the rank of each candidate
 * among the free people adds a small share of meaning to the score. Without it the score is exactly the rules-based one.
 */
export function rankCandidates(
  ix: Index,
  role: DealRole,
  deal: Deal,
  people: Person[],
  period: Period,
  neededPct: number,
  limit = 5,
  closeness?: Map<string, number>,
): Candidate[] {
  const free = people.filter((p) => peakAllocation(ix, p.id, period) + neededPct <= 100);
  const values = closeness ? free.map((p) => closeness.get(p.id)).filter((v): v is number => v !== undefined) : [];
  return free
    .map((person) => {
      const cos = closeness?.get(person.id);
      const meaning = cos === undefined ? undefined : percentileRank(cos, values);
      return { person, match: scoreMatch(ix, person, role, deal, period, meaning) };
    })
    .sort((a, b) => b.match.total - a.match.total)
    .slice(0, limit);
}
