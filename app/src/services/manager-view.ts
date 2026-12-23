/**
 * View model of the Staffing manager home: what is coming up in one location,
 * who is staffed or free, and which opportunities need people.
 */
import { allocationOnDay } from '@/domain/capacity';
import { addDays, weekdaysIn, weeksBetween } from '@/domain/dates';
import { rollOffs, type RollOff } from '@/domain/forecast';
import type { Index } from '@/domain/index';
import { rankCandidates, type Candidate } from '@/domain/match';
import { closenessFor } from './embeddings';
import { isPipeline, isSigned } from '@/domain/revenue';
import { weeklyStaffing, type WeeklyPoint } from '@/domain/staffing';
import type { Deal, DealRole, Person } from '@/domain/types';

export interface BenchPerson {
  person: Person;
  /** First day from which the person has no assignment (today when already free). */
  freeFrom: string;
  allocationToday: number;
}

export interface Opportunity {
  deal: Deal;
  clientName: string;
  openRoles: { role: DealRole; skillName: string; candidates: Candidate[] }[];
  /** Roles of the deal still without anybody. */
  openCount: number;
}

export interface ManagerView {
  locationId: string;
  counts: { staffed: number; partly: number; bench: number; total: number };
  bench: BenchPerson[];
  weeks: { week: string; starts: number; ends: number }[];
  rollOffs: RollOff[];
  opportunities: Opportunity[];
  forecast: WeeklyPoint[];
  benchBySeniority: { seniority: string; people: number }[];
}

/** Builds the Staffing manager home for one location: staffed/partly/bench counts, bench list, weekly starts and ends (13 weeks), roll-offs, a 26-week staffing forecast and open opportunities with ranked candidates. */
export function buildManagerView(ix: Index, locationId: string): ManagerView {
  const today = ix.snapshot.today;
  const horizon = addDays(today, 91);
  const people = ix.snapshot.people.filter((p) => p.locationId === locationId);
  const peopleIds = new Set(people.map((p) => p.id));

  const counts = { staffed: 0, partly: 0, bench: 0, total: people.length };
  const bench: BenchPerson[] = [];
  for (const p of people) {
    const pct = allocationOnDay(ix, p.id, today);
    if (pct >= 90) counts.staffed++;
    else if (pct > 0) counts.partly++;
    else counts.bench++;
    if (pct < 90) {
      const latestEnd = (ix.assignmentsByPerson.get(p.id) ?? []).filter((a) => a.end >= today).map((a) => a.end).sort().pop();
      bench.push({ person: p, freeFrom: pct === 0 ? today : (latestEnd ?? today), allocationToday: pct });
    }
  }
  bench.sort((a, b) => a.allocationToday - b.allocationToday || a.freeFrom.localeCompare(b.freeFrom));

  const weeks = weeksBetween({ start: today, end: horizon }).map((week) => {
    const end = addDays(week, 6);
    const mine = ix.snapshot.assignments.filter((a) => peopleIds.has(a.personId));
    return {
      week,
      starts: mine.filter((a) => a.start >= week && a.start <= end).length,
      ends: mine.filter((a) => a.end >= week && a.end <= end).length,
    };
  });

  const benchBySeniority = ['junior', 'mid', 'senior', 'manager', 'partner'].map((s) => ({
    seniority: s, people: bench.filter((b) => b.person.seniority === s).length,
  }));

  return {
    locationId,
    counts,
    bench,
    weeks,
    rollOffs: rollOffs(ix, today, horizon, locationId),
    opportunities: findOpportunities(ix, people, horizon),
    forecast: weeklyStaffing(ix, people, { start: today, end: addDays(today, 182) }),
    benchBySeniority,
  };
}

/** Signed deals with empty roles and pipeline deals starting soon, with the best people of this location. */
function findOpportunities(ix: Index, people: Person[], horizon: string): Opportunity[] {
  const today = ix.snapshot.today;
  const result: Opportunity[] = [];
  const deals = ix.snapshot.deals
    .filter((d) => (isSigned(d) && d.status !== 'completed' && d.end >= today) || isPipeline(d))
    .filter((d) => d.start <= horizon || (isSigned(d) && d.start <= today))
    .sort((a, b) => a.start.localeCompare(b.start));
  for (const deal of deals) {
    const open = (ix.rolesByDeal.get(deal.id) ?? []).filter((r) => isPipeline(deal) || (ix.assignmentsByRole.get(r.id) ?? []).length === 0);
    if (open.length === 0) continue;
    const period = { start: deal.start > today ? deal.start : today, end: deal.end };
    const openRoles = open.slice(0, 4).map((role) => ({
      role,
      skillName: ix.skill.get(role.skillId)?.name ?? role.skillId,
      candidates: rankCandidates(ix, role, deal, people, period, Math.round(role.fte * 100), 2, closenessFor(role)),
    }));
    if (!openRoles.some((r) => r.candidates.length > 0)) continue;
    result.push({ deal, clientName: ix.client.get(deal.clientId)?.name ?? '', openRoles, openCount: open.length });
    if (result.length >= 14) break;
  }
  return result;
}

export const dealDays =(deal: Deal): number => weekdaysIn(deal);
