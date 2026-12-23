/**
 * Staffing rate and role fill rate (docs/01, section 4.3 and docs/06, section 5).
 *
 * People-based view: how much of the people's capacity is used.
 * Deal-based view : how much of the roles that deals asked for is actually filled.
 */
import { allocatedDays, availableDays } from './capacity';
import { addDays, overlap, weekdaysIn, weeksBetween } from './dates';
import type { Index } from './index';
import type { Assignment, Deal, IsoDate, Period, Person } from './types';

export interface StaffingFigures {
  available: number;
  allocated: number;
  bench: number;
  /** allocated / available, 0 when nobody is available. */
  rate: number;
}

/**
 * Available days, allocated days, bench days and staffing rate (0..1) of a group of people over a period.
 * Allocation is capped at availability per person; `include` restricts which assignments count.
 */
export function staffingFigures(
  ix: Index, people: Person[], period: Period, include?: (a: Assignment) => boolean,
): StaffingFigures {
  let available = 0;
  let allocated = 0;
  for (const p of people) {
    const a = availableDays(ix, p, period);
    available += a;
    allocated += Math.min(allocatedDays(ix, p, period, include), a); // over-allocation is not "extra staffing"
  }
  return { available, allocated, bench: available - allocated, rate: available > 0 ? allocated / available : 0 };
}

/** Staffing figures per group of people (location, seniority, skill domain...). */
export function staffingBy(
  ix: Index,
  people: Person[],
  period: Period,
  groupOf: (p: Person) => string,
): Map<string, StaffingFigures & { people: number }> {
  const groups = new Map<string, Person[]>();
  for (const p of people) {
    const key = groupOf(p);
    groups.set(key, [...(groups.get(key) ?? []), p]);
  }
  const result = new Map<string, StaffingFigures & { people: number }>();
  for (const [key, members] of groups) {
    result.set(key, { ...staffingFigures(ix, members, period), people: members.length });
  }
  return result;
}

export interface FillFigures {
  required: number;
  filled: number;
  rate: number;
}

/** Share of the FTE-days asked by roles of the given deals that have a person assigned. */
export function fillFigures(ix: Index, deals: Deal[], period: Period): FillFigures {
  let required = 0;
  let filled = 0;
  for (const deal of deals) {
    const dealPeriod = overlap(period, deal);
    if (!dealPeriod) continue;
    const days = weekdaysIn(dealPeriod);
    for (const role of ix.rolesByDeal.get(deal.id) ?? []) {
      required += role.fte * days;
      for (const a of ix.assignmentsByRole.get(role.id) ?? []) {
        const o = overlap(dealPeriod, a);
        if (o) filled += (a.allocationPct / 100) * weekdaysIn(o);
      }
    }
  }
  return { required, filled, rate: required > 0 ? Math.min(1, filled / required) : 1 };
}

export interface WeeklyPoint {
  week: IsoDate;
  /** Signed assignments only. */
  signed: number;
  /** Signed assignments plus the weighted pipeline that could fill the bench. */
  withPipeline: number;
}

/** Staffing rate per week, used for the "actual + forecast" chart. */
export function weeklyStaffing(ix: Index, people: Person[], period: Period): WeeklyPoint[] {
  const pipelineDeals = ix.snapshot.deals.filter((d) => ['lead', 'proposal', 'negotiation'].includes(d.status));
  return weeksBetween(period).map((week) => {
    const weekPeriod = { start: week, end: addDays(week, 4) };
    const { available, allocated, bench } = staffingFigures(ix, people, weekPeriod);
    const pipelineDemand = weightedPipelineDays(ix, pipelineDeals, weekPeriod);
    const extra = Math.min(bench, pipelineDemand);
    return {
      week,
      signed: available > 0 ? allocated / available : 0,
      withPipeline: available > 0 ? (allocated + extra) / available : 0,
    };
  });
}

/** FTE-days wanted by the pipeline in a period, weighted by the chance of signing. */
export function weightedPipelineDays(ix: Index, deals: Deal[], period: Period): number {
  let total = 0;
  for (const deal of deals) {
    const o = overlap(period, deal);
    if (!o) continue;
    for (const role of ix.rolesByDeal.get(deal.id) ?? []) total += deal.probability * role.fte * weekdaysIn(o);
  }
  return total;
}

