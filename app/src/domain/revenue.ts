/**
 * Revenue, margin and variance (docs/01 section 4.3, docs/06 section 2.2).
 *
 * Revenue is recognised straight-line over the working days of a deal, so a deal worth 600k
 * over 120 working days yields 5k per working day. Margin subtracts the dummy cost of the days delivered.
 */
import { allocatedDaysFor } from './capacity';
import type { Index } from './index';
import type { Deal, Period } from './types';

/** True once a deal is won: signed, active or completed. */
export const isSigned = (d: Deal): boolean => ['signed', 'active', 'completed'].includes(d.status);
/** True while a deal is still being sold: lead, proposal or negotiation. */
export const isPipeline = (d: Deal): boolean => ['lead', 'proposal', 'negotiation'].includes(d.status);

/** Average daily rate of a deal in USD (value / days sold), 0 when no days were sold. */
export function dailyRate(deal: Deal): number {
  return deal.daysSold > 0 ? deal.valueUsd / deal.daysSold : 0;
}

/**
 * Revenue recognised in the period: days actually delivered on each role x the role's sold daily rate.
 * A role nobody fills earns nothing; a fully staffed deal earns its full value (roles x FTE x days x rate).
 */
export function dealRevenue(ix: Index, deal: Deal, period: Period): number {
  let revenue = 0;
  for (const role of ix.rolesByDeal.get(deal.id) ?? []) {
    for (const a of ix.assignmentsByRole.get(role.id) ?? []) {
      const person = ix.person.get(a.personId);
      if (person) revenue += allocatedDaysFor(person, a, period) * role.dailyRate;
    }
  }
  return revenue;
}

/** Person-days delivered on a deal in the period. */
function deliveredDays(ix: Index, deal: Deal, period: Period): number {
  let days = 0;
  for (const role of ix.rolesByDeal.get(deal.id) ?? []) {
    for (const a of ix.assignmentsByRole.get(role.id) ?? []) {
      const person = ix.person.get(a.personId);
      if (person) days += allocatedDaysFor(person, a, period);
    }
  }
  return days;
}

/** Cost of the days delivered on a deal (dummy daily cost per person). */
export function dealCost(ix: Index, deal: Deal, period: Period): number {
  let cost = 0;
  for (const role of ix.rolesByDeal.get(deal.id) ?? []) {
    for (const a of ix.assignmentsByRole.get(role.id) ?? []) {
      const person = ix.person.get(a.personId);
      if (person) cost += allocatedDaysFor(person, a, period) * person.dailyCost;
    }
  }
  return cost;
}

/** Share (0..1) of a deal's revenue attributed to a location. */
export function locationShare(deal: Deal, locationId: string): number {
  return (deal.split.find((s) => s.locationId === locationId)?.pct ?? 0) / 100;
}

export interface RevenueFigures {
  revenue: number;
  days: number;
  cost: number;
  margin: number;
  marginPct: number;
  /** Revenue per delivered day. */
  avgRate: number;
}

/**
 * Figures over a set of signed deals. When `locationId` is given, revenue and cost are
 * restricted to that location's share of each deal.
 */
export function revenueFigures(ix: Index, deals: Deal[], period: Period, locationId?: string): RevenueFigures {
  let revenue = 0, cost = 0, days = 0;
  for (const deal of deals) {
    const share = locationId ? locationShare(deal, locationId) : 1;
    revenue += dealRevenue(ix, deal, period) * share;
    cost += dealCost(ix, deal, period) * share;
    days += deliveredDays(ix, deal, period) * share;
  }
  const margin = revenue - cost;
  return { revenue, days, cost, margin, marginPct: revenue > 0 ? margin / revenue : 0, avgRate: days > 0 ? revenue / days : 0 };
}

export interface Variance {
  gap: number;
  /** Part of the gap explained by delivering more or fewer days than the target implies. */
  volumeEffect: number;
  /** Part of the gap explained by a higher or lower daily rate. */
  rateEffect: number;
}

/**
 * Splits revenue gap into volume and rate effects.
 * Target days = target revenue / target rate. volume = (days - targetDays) x targetRate; rate = days x (rate - targetRate).
 * The two effects always add up to the gap.
 */
export function varianceSplit(actualRevenue: number, actualDays: number, targetRevenue: number, targetRate: number): Variance {
  const actualRate = actualDays > 0 ? actualRevenue / actualDays : targetRate;
  const targetDays = targetRate > 0 ? targetRevenue / targetRate : 0;
  const volumeEffect = (actualDays - targetDays) * targetRate;
  const rateEffect = actualDays * (actualRate - targetRate);
  return { gap: actualRevenue - targetRevenue, volumeEffect, rateEffect };
}

