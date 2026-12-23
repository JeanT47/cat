/**
 * View model of the Leadership "Revenue" tab: volume (days) and value (dollars) per group,
 * against targets, with the volume / rate split of every gap and what is not working.
 */
import { allocatedDaysFor } from '@/domain/capacity';
import { addDays, addMonths, monthLabel, monthStart, monthsBetween, overlap, quarterOf, toDayNumber, weekdaysIn } from '@/domain/dates';
import type { Index } from '@/domain/index';
import { dealCost, dealRevenue, isPipeline, isSigned, revenueFigures, varianceSplit, type Variance } from '@/domain/revenue';
import { targetValue } from '@/domain/targets';
import type { Deal, Period, Person } from '@/domain/types';
import {
  applyDealFilters, applyPeopleFilters, dealGroup, dimensionOf, groupLabel, personGroup, type DimensionKey, type Filters,
} from './dimensions';

export interface RevenueRow {
  value: string;
  label: string;
  revenue: number;
  days: number;
  avgRate: number;
  marginPct: number;
  targetRevenue?: number;
  gap?: number;
  variance?: Variance;
}

export interface RevenueView {
  totals: { revenue: number; days: number; avgRate: number; marginPct: number; backlog: number; weightedPipeline: number };
  rows: RevenueRow[];
  monthly: { month: string; label: string; actual: number; signedFuture: number; pipeline: number; target?: number }[];
  problems: { label: string; detail: string }[];
}

interface Input {
  period: Period;
  dimension: DimensionKey;
  filters: Filters;
}

interface Contribution {
  person: Person;
  deal: Deal;
  revenue: number;
  cost: number;
  days: number;
}

/** Short dollar amount: "$12k" below a million, "$1.2M" above, with a leading minus for negatives. */
export const money =(x: number): string => {
  const sign = x < 0 ? '-' : '';
  const a = Math.abs(x);
  return a >= 1e6 ? `${sign}$${(a / 1e6).toFixed(1)}M` : `${sign}$${Math.round(a / 1000)}k`;
};

/** Revenue, cost and days of every assignment in the period (the base of non-location groupings). */
function contributions(ix: Index, period: Period, people: Set<string>, deals: Set<string>): Contribution[] {
  const result: Contribution[] = [];
  for (const a of ix.snapshot.assignments) {
    if (!people.has(a.personId)) continue;
    const role = ix.role.get(a.dealRoleId);
    const deal = role && ix.deal.get(role.dealId);
    const person = ix.person.get(a.personId);
    if (!role || !deal || !person || !deals.has(deal.id)) continue;
    const days = allocatedDaysFor(person, a, period);
    if (days > 0) result.push({ person, deal, days, revenue: days * role.dailyRate, cost: days * person.dailyCost });
  }
  return result;
}

/**
 * A quarterly target over a period. Revenue targets add up in proportion to the days of each quarter covered;
 * rate targets are averaged with the same weights.
 */
function targetOver(ix: Index, scope: string, metric: 'revenue' | 'daily_rate', period: Period): number | undefined {
  let total = 0;
  let weight = 0;
  for (let q = quarterOf(period.start).start; q <= period.end; q = addDays(quarterOf(q).end, 1)) {
    const value = targetValue(ix.snapshot, scope, metric, q);
    const o = overlap(period, quarterOf(q));
    if (value === undefined || !o) continue;
    const share = (toDayNumber(o.end) - toDayNumber(o.start) + 1) / (toDayNumber(quarterOf(q).end) - toDayNumber(q) + 1);
    total += value * share;
    weight += share;
  }
  if (weight === 0) return undefined;
  return metric === 'revenue' ? total : total / weight;
}

/** Builds the Leadership revenue tab for a period, dimension and filters. Shows cost and margin, so only call it for Leadership. */
export function buildRevenueView(ix: Index, { period, dimension, filters }: Input): RevenueView {
  const today = ix.snapshot.today;
  const dim = dimensionOf(dimension);
  const people = applyPeopleFilters(ix, ix.snapshot.people, filters);
  const deals = applyDealFilters(ix, ix.snapshot.deals.filter(isSigned), filters);
  const peopleIds = new Set(people.map((p) => p.id));
  const dealIds = new Set(deals.map((d) => d.id));
  const locationFilter = filters.location ?? filters.staffingManager;

  const rows: RevenueRow[] = [];
  const addRow = (value: string, revenue: number, cost: number, days: number, scope?: string) => {
    const targetRevenue = scope ? targetOver(ix, scope, 'revenue', period) : undefined;
    const targetRate = scope ? targetOver(ix, scope, 'daily_rate', period) : undefined;
    rows.push({
      value,
      label: groupLabel(ix, dimension, value),
      revenue,
      days,
      avgRate: days > 0 ? revenue / days : 0,
      marginPct: revenue > 0 ? (revenue - cost) / revenue : 0,
      targetRevenue,
      gap: targetRevenue === undefined ? undefined : revenue - targetRevenue,
      variance: targetRevenue !== undefined && targetRate ? varianceSplit(revenue, days, targetRevenue, targetRate) : undefined,
    });
  };

  if (dimension === 'location' || dimension === 'staffingManager') {
    // Revenue per location follows each deal's own split (docs/03, section 4.3).
    for (const loc of ix.snapshot.locations) {
      if (locationFilter && loc.id !== locationFilter) continue;
      const f = revenueFigures(ix, deals, period, loc.id);
      addRow(loc.id, f.revenue, f.cost, f.days, loc.id);
    }
  } else if (dim.kind === 'deal') {
    const groups = new Map<string, Deal[]>();
    for (const d of deals) {
      const key = dealGroup(ix, dimension, d);
      groups.set(key, [...(groups.get(key) ?? []), d]);
    }
    for (const [value, members] of groups) {
      const f = revenueFigures(ix, members, period);
      addRow(value, f.revenue, f.cost, f.days);
    }
  } else {
    const groups = new Map<string, Contribution[]>();
    for (const c of contributions(ix, period, peopleIds, dealIds)) {
      const key = personGroup(ix, dimension, c.person);
      groups.set(key, [...(groups.get(key) ?? []), c]);
    }
    for (const [value, list] of groups) {
      addRow(value, sum(list, (c) => c.revenue), sum(list, (c) => c.cost), sum(list, (c) => c.days));
    }
  }
  rows.sort((a, b) => b.revenue - a.revenue);

  const total = revenueFigures(ix, deals, period);
  const pipeline = ix.snapshot.deals.filter(isPipeline);

  return {
    totals: {
      revenue: total.revenue,
      days: total.days,
      avgRate: total.avgRate,
      marginPct: total.marginPct,
      backlog: revenueFigures(ix, deals, { start: addDays(today, 1), end: '2099-12-31' }).revenue,
      weightedPipeline: sum(pipeline, (d) => d.valueUsd * d.probability),
    },
    rows,
    monthly: monthlySeries(ix, deals, pipeline, locationFilter),
    problems: explainProblems(ix, deals, rows, period),
  };
}

const sum = <T,>(items: T[], value: (item: T) => number): number => items.reduce((s, item) => s + value(item), 0);

/** Six months back and six months ahead: delivered revenue, signed revenue still to deliver, weighted pipeline, target. */
function monthlySeries(ix: Index, deals: Deal[], pipeline: Deal[], location?: string) {
  const today = ix.snapshot.today;
  const months = monthsBetween({ start: addMonths(monthStart(today), -6), end: addMonths(monthStart(today), 6) });
  return months.map((m) => {
    const period = { start: m, end: addDays(addMonths(m, 1), -1) };
    const revenue = revenueFigures(ix, deals, period, location).revenue;
    const started = period.start <= today;
    const pipelineValue = sum(pipeline, (d) => {
      const o = overlap(period, d);
      if (!o) return 0;
      const locationShare = location ? (d.split.find((s) => s.locationId === location)?.pct ?? 20) / 100 : 1;
      return d.valueUsd * d.probability * (weekdaysIn(o) / Math.max(1, weekdaysIn(d))) * locationShare;
    });
    return {
      month: m,
      label: monthLabel(m),
      actual: started ? revenue : 0,
      signedFuture: started ? 0 : revenue,
      pipeline: pipelineValue,
      target: targetOver(ix, location ?? 'global', 'revenue', period),
    };
  });
}

function explainProblems(ix: Index, deals: Deal[], rows: RevenueRow[], period: Period) {
  const problems: { label: string; detail: string }[] = [];

  for (const r of rows.filter((x) => x.variance && (x.gap ?? 0) < 0).sort((a, b) => (a.gap ?? 0) - (b.gap ?? 0)).slice(0, 2)) {
    const v = r.variance!;
    const driver = Math.abs(v.volumeEffect) >= Math.abs(v.rateEffect) ? 'fewer days delivered than planned' : 'a lower daily rate than planned';
    problems.push({
      label: `${r.label} revenue below target`,
      detail: `${money(r.gap!)} gap, mostly ${driver} (volume ${money(v.volumeEffect)}, rate ${money(v.rateEffect)}).`,
    });
  }

  const thin = deals
    .map((deal) => {
      const o = overlap(period, deal);
      const revenue = o ? dealRevenue(ix, deal, o) : 0;
      return { deal, revenue, margin: o && revenue > 0 ? (revenue - dealCost(ix, deal, o)) / revenue : 1 };
    })
    .filter((x) => x.revenue > 100_000 && x.margin < 0.2)
    .sort((a, b) => a.margin - b.margin)
    .slice(0, 3);
  for (const x of thin) {
    problems.push({
      label: x.deal.name,
      detail: `Margin ${Math.round(x.margin * 100)}% on ${money(x.revenue)} of revenue.`,
    });
  }

  const byClient = new Map<string, number>();
  for (const d of deals) byClient.set(d.clientId, (byClient.get(d.clientId) ?? 0) + dealRevenue(ix, d, period));
  const total = sum([...byClient.values()], (v) => v);
  const [topClient, topRevenue] = [...byClient].sort((a, b) => b[1] - a[1])[0] ?? [];
  if (topClient && total > 0 && topRevenue / total > 0.1) {
    problems.push({
      label: `${ix.client.get(topClient)?.name} concentration`,
      detail: `${Math.round((topRevenue / total) * 100)}% of the revenue of this view.`,
    });
  }
  return problems;
}
