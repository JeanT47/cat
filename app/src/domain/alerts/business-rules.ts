/** Alert rules about clients, revenue and targets. */
import { allocatedDays, availableDays } from '../capacity';
import { addDays, maxDate, minDate, quarterLabel, quarterOf, weekdaysIn } from '../dates';
import { rollOffs } from '../forecast';
import { isPipeline, isSigned, locationShare, revenueFigures, dealRevenue, dealCost } from '../revenue';
import { staffingBy, weightedPipelineDays } from '../staffing';
import { staffingTarget, targetValue } from '../targets';
import { usd, type RuleContext } from './context';
import type { Alert } from './types';

/** Warning when a signed deal ends within `days` and its client has no other pipeline or future deal. */
export function contractEndingAlerts(ctx: RuleContext): Alert[] {
  const { ix, today, params } = ctx;
  const alerts: Alert[] = [];
  for (const deal of ix.snapshot.deals) {
    if (!isSigned(deal) || deal.status === 'completed' || deal.end < today || deal.end > addDays(today, params.days)) continue;
    const followUp = ix.snapshot.deals.some((d) => d.clientId === deal.clientId && d.id !== deal.id && (isPipeline(d) || d.start > today) && d.status !== 'lost');
    if (followUp) continue;
    alerts.push({
      key: `contract-ending:${deal.id}`, ruleId: 'contract-ending', dealId: deal.id, severity: 'warning', date: deal.end,
      audience: ['account_lead', 'leadership'], accountLeadId: deal.accountLeadId,
      title: `${deal.name} ends on ${deal.end} with no follow-up`,
      detail: 'No pipeline or future deal exists for this client.',
      evidence: [{ label: 'Deal value', value: usd(deal.valueUsd) }, { label: 'Team', value: `${ix.rolesByDeal.get(deal.id)?.length ?? 0} roles` }],
      suggestion: 'Open a conversation about an extension or a next phase.', link: `/deals/${deal.id}`,
    });
  }
  return alerts;
}

/** One alert per location whose staffing rate this quarter is below target by `points`; critical from `criticalPoints`. */
export function staffingVsTargetAlerts(ctx: RuleContext): Alert[] {
  const { ix, today, params } = ctx;
  const quarter = quarterOf(today);
  const alerts: Alert[] = [];
  for (const [locationId, figures] of staffingBy(ix, ix.snapshot.people, quarter, (p) => p.locationId)) {
    const target = staffingTarget(ix.snapshot, locationId, quarter.start);
    if (target === undefined) continue;
    const gapPoints = (figures.rate - target) * 100;
    if (gapPoints >= -params.points) continue;
    const name = ix.location.get(locationId)?.name ?? locationId;
    alerts.push({
      key: `staffing-vs-target:${locationId}:${quarter.start}`, ruleId: 'staffing-vs-target',
      severity: gapPoints <= -params.criticalPoints ? 'critical' : 'warning', date: today,
      audience: ['leadership', 'staffing_manager'], locationId,
      title: `${name} staffing ${Math.round(figures.rate * 100)}% vs target ${Math.round(target * 100)}% (${quarterLabel(today)})`,
      detail: `${Math.round(-gapPoints)} points below target.`,
      evidence: [{ label: 'Bench (days)', value: String(Math.round(figures.bench)) }, { label: 'People', value: String(figures.people) }],
      suggestion: 'See the targets view for bench people and matching opportunities.', link: `/leadership/staffing?f_location=${locationId}&dim=function`,
    });
  }
  return alerts;
}

/**
 * One leadership alert when the revenue expected to be lost in the next 90 days exceeds `usd` (critical above twice that).
 * Each ending deal counts its recent daily revenue for the days after it ends, times the chance it is not extended.
 */
export function revenueAtRiskAlerts(ctx: RuleContext): Alert[] {
  const { ix, today, params } = ctx;
  const horizon = addDays(today, 90);
  let atRisk = 0;
  const rows: { label: string; value: string; amount: number }[] = [];
  for (const r of rollOffs(ix, today, horizon)) {
    const lastFourWeeks = { start: addDays(r.end, -28), end: r.end };
    const dailyRevenue = dealRevenue(ix, r.deal, lastFourWeeks) / Math.max(1, weekdaysIn(lastFourWeeks));
    const lostDays = weekdaysIn({ start: addDays(r.end, 1), end: horizon });
    const expected = (1 - r.extensionProbability) * dailyRevenue * lostDays;
    atRisk += expected;
    rows.push({ label: r.deal.name, value: `${usd(expected)} (ends ${r.end})`, amount: expected });
  }
  if (atRisk < params.usd) return [];
  return [{
    key: 'revenue-at-risk', ruleId: 'revenue-at-risk', severity: atRisk > params.usd * 2 ? 'critical' : 'warning', date: today,
    audience: ['leadership'], title: `${usd(atRisk)} revenue at risk in the next 90 days`,
    detail: 'Expected loss from contracts ending without extension, weighted by extension probability.',
    evidence: rows.sort((a, b) => b.amount - a.amount).slice(0, 8).map(({ label, value }) => ({ label, value })),
    suggestion: 'Prioritise extension talks on the largest contracts.', link: '/leadership/revenue',
  }];
}

/** Warning when weighted pipeline demand covers less than `coveragePct` of the days nobody is booked over the next `days`. */
export function pipelineCoverageAlerts(ctx: RuleContext): Alert[] {
  const { ix, today, params } = ctx;
  const period = { start: today, end: addDays(today, params.days) };
  const pipeline = ix.snapshot.deals.filter(isPipeline);
  const demand = weightedPipelineDays(ix, pipeline, period);
  const freeDays = ix.snapshot.people.length * weekdaysIn(period) - ix.snapshot.assignments.reduce((sum, a) => {
    const start = a.start > period.start ? a.start : period.start;
    const end = a.end < period.end ? a.end : period.end;
    return start <= end ? sum + (weekdaysIn({ start, end }) * a.allocationPct) / 100 : sum;
  }, 0);
  const coverage = freeDays > 0 ? demand / freeDays : 1;
  if (coverage * 100 >= params.coveragePct) return [];
  return [{
    key: 'pipeline-coverage', ruleId: 'pipeline-coverage', severity: 'warning', date: today,
    audience: ['leadership'], title: `Pipeline covers only ${Math.round(coverage * 100)}% of free capacity in the next ${params.days} days`,
    detail: 'Weighted pipeline demand against days nobody is booked on.',
    evidence: [{ label: 'Weighted pipeline (FTE-days)', value: String(Math.round(demand)) }, { label: 'Free capacity (days)', value: String(Math.round(freeDays)) }],
    suggestion: 'Accelerate proposals or move free people to training and internal work.', link: '/leadership/staffing',
  }];
}

/** Active deals with at least $50k revenue to date whose margin to date is below `marginPct`; critical when negative. */
export function lowMarginAlerts(ctx: RuleContext): Alert[] {
  const { ix, today, params } = ctx;
  const alerts: Alert[] = [];
  for (const deal of ix.snapshot.deals) {
    if (deal.status !== 'active') continue;
    const period = { start: deal.start, end: today };
    const revenue = dealRevenue(ix, deal, period);
    if (revenue < 50_000) continue;
    const marginPct = ((revenue - dealCost(ix, deal, period)) / revenue) * 100;
    if (marginPct >= params.marginPct) continue;
    alerts.push({
      key: `low-margin:${deal.id}`, ruleId: 'low-margin', dealId: deal.id, severity: marginPct < 0 ? 'critical' : 'warning', date: today,
      audience: ['leadership'], accountLeadId: deal.accountLeadId,
      title: `${deal.name}: margin is ${Math.round(marginPct)}%`,
      detail: 'Margin to date on this deal.',
      evidence: [{ label: 'Revenue to date', value: usd(revenue) }, { label: 'Margin to date', value: usd(revenue - dealCost(ix, deal, period)) }],
      suggestion: 'Review the team mix and the daily rates.', link: `/deals/${deal.id}`, leadershipLink: `/leadership/clients?client=${deal.clientId}`,
    });
  }
  return alerts;
}

/** Info alert for each client above `sharePct` of signed-deal revenue over the last 365 days. */
export function concentrationAlerts(ctx: RuleContext): Alert[] {
  const { ix, today, params } = ctx;
  const period = { start: addDays(today, -365), end: today };
  const total = revenueFigures(ix, ix.snapshot.deals.filter(isSigned), period).revenue;
  const byClient = new Map<string, number>();
  for (const deal of ix.snapshot.deals.filter(isSigned)) {
    byClient.set(deal.clientId, (byClient.get(deal.clientId) ?? 0) + dealRevenue(ix, deal, period));
  }
  return [...byClient]
    .filter(([, revenue]) => total > 0 && (revenue / total) * 100 > params.sharePct)
    .map(([clientId, revenue]) => ({
      key: `client-concentration:${clientId}`, ruleId: 'client-concentration', severity: 'info' as const, date: today,
      audience: ['leadership'] as Alert['audience'],
      title: `${ix.client.get(clientId)?.name} is ${Math.round((revenue / total) * 100)}% of revenue (last 12 months)`,
      detail: 'High dependence on one client.',
      evidence: [{ label: 'Revenue, 12 months', value: usd(revenue) }],
      suggestion: 'Diversify the account base.', link: '/leadership/revenue', leadershipLink: `/leadership/clients?client=${clientId}`,
    }));
}

/**
 * One alert per location: signed deals with roles nobody fills, added up. For each open role the revenue not earned is
 * daily rate x FTE x working days in the next `days`; each deal counts for a location in proportion to its revenue split.
 * Alert above `usd`, critical above `criticalUsd`. The evidence lists clients, never people.
 */
export function openRolesImpactAlerts(ctx: RuleContext): Alert[] {
  const { ix, today, params } = ctx;
  const horizon = addDays(today, params.days);
  const perLocation = new Map<string, { amount: number; roles: number; byClient: Map<string, { roles: number; amount: number }> }>();
  for (const deal of ix.snapshot.deals) {
    if (!isSigned(deal) || deal.status === 'completed' || deal.end < today || deal.start > horizon) continue;
    const window = { start: maxDate(deal.start, today), end: minDate(deal.end, horizon) };
    const days = weekdaysIn(window);
    for (const role of ix.rolesByDeal.get(deal.id) ?? []) {
      if ((ix.assignmentsByRole.get(role.id) ?? []).length > 0) continue;
      const amount = role.dailyRate * role.fte * days;
      for (const { locationId } of deal.split) {
        const share = locationShare(deal, locationId);
        const entry = perLocation.get(locationId) ?? { amount: 0, roles: 0, byClient: new Map() };
        entry.amount += amount * share;
        entry.roles += share;
        const client = entry.byClient.get(deal.clientId) ?? { roles: 0, amount: 0 };
        client.roles += share;
        client.amount += amount * share;
        entry.byClient.set(deal.clientId, client);
        perLocation.set(locationId, entry);
      }
    }
  }
  const alerts: Alert[] = [];
  for (const [locationId, entry] of perLocation) {
    if (entry.amount < params.usd) continue;
    const name = ix.location.get(locationId)?.name ?? locationId;
    const roles = Math.round(entry.roles);
    alerts.push({
      key: `open-roles-impact:${locationId}`, ruleId: 'open-roles-impact', severity: entry.amount >= params.criticalUsd ? 'critical' : 'warning', date: today,
      audience: ['leadership'], locationId,
      title: `${name}: ${roles} open ${roles === 1 ? 'role delays' : 'roles delay'} ${usd(entry.amount)} of revenue (next ${params.days} days)`,
      detail: 'Roles on signed deals that nobody fills yet, valued at their sold daily rate.',
      evidence: [...entry.byClient].sort((a, b) => b[1].amount - a[1].amount).slice(0, 6)
        .map(([clientId, c]) => ({ label: ix.client.get(clientId)?.name ?? clientId, value: `${Math.round(c.roles)} roles, ${usd(c.amount)}` })),
      suggestion: 'Ask the staffing manager of the location for a plan on the biggest clients first.', link: `/leadership/clients?location=${locationId}`,
    });
  }
  return alerts;
}

/**
 * One alert per location whose bench cost this quarter is above `usd` (critical above `criticalUsd`).
 * Bench = available days minus booked days, valued at each person's dummy daily cost. No names in the alert.
 */
export function benchCostAlerts(ctx: RuleContext): Alert[] {
  const { ix, today, params } = ctx;
  const quarter = quarterOf(today);
  const perLocation = new Map<string, { cost: number; days: number; people: number }>();
  for (const person of ix.snapshot.people) {
    const benchDays = Math.max(0, availableDays(ix, person, quarter) - allocatedDays(ix, person, quarter));
    const entry = perLocation.get(person.locationId) ?? { cost: 0, days: 0, people: 0 };
    entry.cost += benchDays * person.dailyCost;
    entry.days += benchDays;
    entry.people += 1;
    perLocation.set(person.locationId, entry);
  }
  const alerts: Alert[] = [];
  for (const [locationId, entry] of perLocation) {
    if (entry.cost < params.usd) continue;
    const name = ix.location.get(locationId)?.name ?? locationId;
    alerts.push({
      key: `bench-cost:${locationId}:${quarter.start}`, ruleId: 'bench-cost', severity: entry.cost >= params.criticalUsd ? 'critical' : 'warning', date: today,
      audience: ['leadership'], locationId,
      title: `${name}: the bench costs ${usd(entry.cost)} this quarter (${quarterLabel(today)})`,
      detail: `${Math.round(entry.days)} days nobody is booked, among ${entry.people} people.`,
      evidence: [{ label: 'Bench days', value: String(Math.round(entry.days)) }, { label: 'Cost of the bench', value: usd(entry.cost) }],
      suggestion: 'See the staffing view and the opportunities that could use these days.', link: `/leadership/staffing?f_location=${locationId}&dim=function`,
    });
  }
  return alerts;
}

/**
 * One alert per location (and for the company) whose revenue from the work already booked this quarter is below its
 * revenue target by more than `pct` percent (critical beyond `criticalPct`).
 */
export function revenueForecastAlerts(ctx: RuleContext): Alert[] {
  const { ix, today, params } = ctx;
  const quarter = quarterOf(today);
  const signed = ix.snapshot.deals.filter(isSigned);
  const alerts: Alert[] = [];
  for (const scope of ['global', ...ix.snapshot.locations.map((l) => l.id)]) {
    const target = targetValue(ix.snapshot, scope, 'revenue', quarter.start);
    if (!target) continue;
    const forecast = revenueFigures(ix, signed, quarter, scope === 'global' ? undefined : scope).revenue;
    const gapPct = ((target - forecast) / target) * 100;
    if (gapPct <= params.pct) continue;
    const name = scope === 'global' ? 'Company' : ix.location.get(scope)?.name ?? scope;
    alerts.push({
      key: `revenue-forecast:${scope}:${quarter.start}`, ruleId: 'revenue-forecast', severity: gapPct > params.criticalPct ? 'critical' : 'warning', date: today,
      audience: ['leadership'], locationId: scope === 'global' ? undefined : scope,
      title: `${name}: booked revenue ${usd(forecast)} vs target ${usd(target)} (${quarterLabel(today)})`,
      detail: `${Math.round(gapPct)}% below the target, counting only work already booked.`,
      evidence: [{ label: 'Booked revenue', value: usd(forecast) }, { label: 'Target', value: usd(target) }],
      suggestion: 'Fill open roles and bring pipeline deals forward.', link: scope === 'global' ? '/leadership/revenue' : `/leadership/revenue?f_location=${scope}&dim=sector`,
    });
  }
  return alerts;
}
