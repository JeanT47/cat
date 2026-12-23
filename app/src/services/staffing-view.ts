/**
 * View model of the Leadership "Staffing" tab: figures per group, targets, trend and what is not working.
 * Pure data in, plain objects out; the page only has to display them.
 */
import { addDays, quarterOf, weeksBetween } from '@/domain/dates';
import type { Index } from '@/domain/index';
import { isSigned } from '@/domain/revenue';
import { fillFigures, staffingFigures, weeklyStaffing } from '@/domain/staffing';
import { staffingTarget, targetStatus, type TargetStatus } from '@/domain/targets';
import { rollOffs } from '@/domain/forecast';
import type { Assignment, Period } from '@/domain/types';
import {
  applyDealFilters, applyPeopleFilters, dealGroup, dimensionOf, groupLabel, personGroup, type DimensionKey, type Filters,
} from './dimensions';

export interface StaffingRow {
  value: string;
  label: string;
  /** Number of people (people dimensions) or deals (deal dimensions). */
  count: number;
  rate: number;
  /** Rate over the remaining part of the period (signed assignments only); null when the period is over. */
  forecast: number | null;
  target?: number;
  gapPoints?: number;
  status: TargetStatus;
  /** Weekly rate over the last 8 weeks. */
  trend: number[];
}

export interface StaffingView {
  metricLabel: string;
  totals: { rate: number; benchDays: number; unfilledRoles: number; weakMatchShare: number; people: number };
  rows: StaffingRow[];
  timeline: { week: string; signed: number; withPipeline: number; target?: number }[];
  problems: { label: string; detail: string }[];
}

interface Input {
  period: Period;
  dimension: DimensionKey;
  filters: Filters;
}

/** Builds the Leadership staffing tab for a period, dimension and filters: rate, forecast, target gap and 8-week trend per group, plus weekly timeline and problems. */
export function buildStaffingView(ix: Index, { period, dimension, filters }: Input): StaffingView {
  const today = ix.snapshot.today;
  const dim = dimensionOf(dimension);
  const people = applyPeopleFilters(ix, ix.snapshot.people, filters);
  const deals = applyDealFilters(ix, ix.snapshot.deals.filter(isSigned), filters);
  const dealIds = new Set(deals.map((d) => d.id));
  const onSelectedDeals = (a: Assignment) => dealIds.has(ix.role.get(a.dealRoleId)?.dealId ?? '');
  const hasDealFilter = Boolean(filters.accountLead || filters.sector || filters.size || filters.region);
  const include = hasDealFilter ? onSelectedDeals : undefined;

  const remaining: Period | null = period.end > today ? { start: period.start > today ? period.start : addDays(today, 1), end: period.end } : null;
  const last8Weeks = weeksBetween({ start: addDays(today, -49), end: today }).slice(-8);
  const quarterStart = quarterOf(period.start).start;

  const rows: StaffingRow[] = [];
  if (dim.kind === 'people') {
    const groups = new Map<string, typeof people>();
    for (const p of people) {
      const key = personGroup(ix, dimension, p);
      groups.set(key, [...(groups.get(key) ?? []), p]);
    }
    for (const [value, members] of groups) {
      const rate = staffingFigures(ix, members, period, include).rate;
      const target = dim.key === 'location' || dim.key === 'staffingManager' ? staffingTarget(ix.snapshot, value, quarterStart) : undefined;
      rows.push({
        value, label: groupLabel(ix, dimension, value), count: members.length, rate,
        forecast: remaining ? staffingFigures(ix, members, remaining, include).rate : null,
        target, gapPoints: target === undefined ? undefined : (rate - target) * 100, status: targetStatus(rate, target),
        trend: last8Weeks.map((w) => staffingFigures(ix, members, { start: w, end: addDays(w, 4) }, include).rate),
      });
    }
  } else {
    const groups = new Map<string, typeof deals>();
    for (const d of deals) {
      const key = dealGroup(ix, dimension, d);
      groups.set(key, [...(groups.get(key) ?? []), d]);
    }
    for (const [value, members] of groups) {
      const rate = fillFigures(ix, members, period).rate;
      rows.push({
        value, label: groupLabel(ix, dimension, value), count: members.length, rate,
        forecast: remaining ? fillFigures(ix, members, remaining).rate : null,
        status: targetStatus(rate, undefined),
        trend: last8Weeks.map((w) => fillFigures(ix, members, { start: w, end: addDays(w, 4) }).rate),
      });
    }
  }
  rows.sort((a, b) => a.rate - b.rate);

  const figures = staffingFigures(ix, people, period, include);
  const globalTarget = staffingTarget(ix.snapshot, filters.location ?? 'global', quarterStart);
  const timeline = weeklyStaffing(ix, people, { start: addDays(today, -91), end: addDays(today, 91) }).map((w) => ({ ...w, target: globalTarget }));

  return {
    metricLabel: dim.kind === 'people' ? 'Staffing rate' : 'Roles filled',
    totals: {
      rate: figures.rate,
      benchDays: Math.round(figures.bench),
      unfilledRoles: countUnfilled(ix, deals, period),
      weakMatchShare: 0, // filled by the page from the alert engine (kept out of this module on purpose)
      people: people.length,
    },
    rows,
    timeline,
    problems: explainProblems(ix, rows, dimension, today),
  };
}

function countUnfilled(ix: Index, deals: ReturnType<typeof applyDealFilters>, period: Period): number {
  let count = 0;
  for (const deal of deals) {
    if (deal.end < period.start || deal.start > period.end) continue;
    for (const role of ix.rolesByDeal.get(deal.id) ?? []) if ((ix.assignmentsByRole.get(role.id) ?? []).length === 0) count++;
  }
  return count;
}

/** The worst segments, with plain-language drivers (bench, roll-offs). */
function explainProblems(ix: Index, rows: StaffingRow[], dimension: DimensionKey, today: string): { label: string; detail: string }[] {
  const dim = dimensionOf(dimension);
  const horizon = addDays(today, 90);
  return rows
    .filter((r) => r.status !== 'on-track' || r.rate < 0.7)
    .sort((a, b) => (a.gapPoints ?? a.rate * 100 - 100) - (b.gapPoints ?? b.rate * 100 - 100))
    .slice(0, 4)
    .map((r) => {
      const parts: string[] = [`${Math.round(r.rate * 100)}% ${dim.kind === 'people' ? 'staffed' : 'of roles filled'}`];
      if (r.gapPoints !== undefined) parts.push(`${Math.round(-r.gapPoints)} points below target`);
      if (dim.kind === 'people' && (dimension === 'location' || dimension === 'staffingManager')) {
        const upcoming = rollOffs(ix, today, horizon, r.value);
        const people = upcoming.reduce((s, x) => s + x.people.length, 0);
        if (people > 0) parts.push(`${people} people roll off within 90 days`);
      }
      return { label: r.label, detail: parts.join(', ') };
    });
}
