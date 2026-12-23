/** Alert rules about people and roles: roll-offs, bench, over-allocation, gaps, weak matches. */
import { allocationOnDay, workingDays } from '../capacity';
import { addDays, weekStart } from '../dates';
import { rollOffs } from '../forecast';
import { rankCandidates, scoreMatch } from '../match';
import { isPipeline, isSigned } from '../revenue';
import { overlapHours } from '../timezone';
import type { Deal, DealRole } from '../types';
import { plural, type RuleContext } from './context';
import type { Alert } from './types';

/** Roles of signed deals that nobody covers for (most of) the time left. */
export function unfilledRoles(ctx: RuleContext, withinDays: number): { deal: Deal; role: DealRole; coverage: number }[] {
  const { ix, today } = ctx;
  const result: { deal: Deal; role: DealRole; coverage: number }[] = [];
  for (const deal of ix.snapshot.deals) {
    if (!isSigned(deal) || deal.status === 'completed' || deal.end < today || deal.start > addDays(today, withinDays)) continue;
    const from = deal.start > today ? deal.start : today;
    const span = Math.max(1, workingDays('paris', { start: from, end: deal.end }));
    for (const role of ix.rolesByDeal.get(deal.id) ?? []) {
      let covered = 0;
      for (const a of ix.assignmentsByRole.get(role.id) ?? []) {
        const start = a.start > from ? a.start : from;
        const end = a.end < deal.end ? a.end : deal.end;
        if (start <= end) covered += (workingDays('paris', { start, end }) * a.allocationPct) / 100;
      }
      const coverage = covered / (span * role.fte);
      if (coverage < 0.9) result.push({ deal, role, coverage });
    }
  }
  return result;
}

/** One alert per deal ending within `days` that leaves people with no later assignment; critical when it ends within `criticalDays`. */
export function rolloffAlerts(ctx: RuleContext): Alert[] {
  const { ix, today, params } = ctx;
  const alerts: Alert[] = [];
  for (const r of rollOffs(ix, today, addDays(today, params.days))) {
    const free = r.people.filter((p) => !(ix.assignmentsByPerson.get(p.id) ?? []).some((a) => a.start > r.end));
    if (free.length === 0) continue;
    const daysLeft = Math.round((Date.parse(r.end) - Date.parse(today)) / 86_400_000);
    const locations = [...new Set(free.map((p) => p.locationId))];
    alerts.push({
      key: `rolloff:${r.deal.id}`, ruleId: 'rolloff', dealId: r.deal.id, date: r.end,
      severity: daysLeft <= params.criticalDays ? 'critical' : 'warning',
      audience: ['staffing_manager', 'leadership'], locationId: locations.length === 1 ? locations[0] : undefined,
      accountLeadId: r.deal.accountLeadId,
      title: `${r.clientName} ends in ${plural(daysLeft, 'day')}: ${plural(free.length, 'person')} with nothing next`,
      detail: `${r.deal.name}. Extension probability ${Math.round(r.extensionProbability * 100)}%.`,
      evidence: [
        ...free.slice(0, 8).map((p) => ({ label: p.name, value: `${p.fn}, ${p.seniority}, ${ix.location.get(p.locationId)?.name}` })),
        ...r.reasons.map((reason) => ({ label: 'Why this probability', value: reason })),
      ],
      suggestion: 'Check the pipeline for deals starting around this date that fit these people.',
      link: `/deals/${r.deal.id}`,
    });
  }
  return alerts;
}

/** Warning per location listing people with no assignment in the `weeks` before or after today and no absence today. */
export function longBenchAlerts(ctx: RuleContext): Alert[] {
  const { ix, today, params } = ctx;
  const from = addDays(today, -params.weeks * 7);
  const to = addDays(today, params.weeks * 7);
  const byLocation = new Map<string, string[]>();
  for (const p of ix.snapshot.people) {
    const busy = (ix.assignmentsByPerson.get(p.id) ?? []).some((a) => a.end >= from && a.start <= to);
    const absent = (ix.absencesByPerson.get(p.id) ?? []).some((a) => a.end >= today && a.start <= today);
    if (!busy && !absent) byLocation.set(p.locationId, [...(byLocation.get(p.locationId) ?? []), p.name]);
  }
  return [...byLocation].map(([locationId, names]) => ({
    key: `long-bench:${locationId}`, ruleId: 'long-bench', severity: 'warning' as const, date: today,
    audience: ['staffing_manager', 'leadership'] as Alert['audience'], locationId,
    title: `${ix.location.get(locationId)?.name}: ${plural(names.length, 'person')} without assignment for ${params.weeks}+ weeks`,
    detail: 'No assignment in the last or the next weeks.',
    evidence: names.slice(0, 12).map((n) => ({ label: n, value: 'on bench' })),
    suggestion: 'Match them with open pipeline roles.', link: '/planning?focus=free',
  }));
}

/** Critical alert (one per person) when allocation exceeds 100% on a Monday between this week and `days` ahead. */
export function overAllocationAlerts(ctx: RuleContext): Alert[] {
  const { ix, today, params } = ctx;
  const alerts: Alert[] = [];
  for (const p of ix.snapshot.people) {
    for (let day = weekStart(today); day <= addDays(today, params.days); day = addDays(day, 7)) {
      const pct = allocationOnDay(ix, p.id, day);
      if (pct > 100) {
        alerts.push({
          key: `over-allocation:${p.id}`, ruleId: 'over-allocation', severity: 'critical', date: day,
          audience: ['staffing_manager', 'leadership'], locationId: p.locationId,
          title: `${p.name} is allocated ${pct}% in the week of ${day}`,
          detail: 'Allocation above 100% of capacity.',
          evidence: (ix.assignmentsByPerson.get(p.id) ?? []).filter((a) => a.start <= day && a.end >= day).map((a) => ({
            label: ix.deal.get(ix.role.get(a.dealRoleId)?.dealId ?? '')?.name ?? a.dealRoleId, value: `${a.allocationPct}% until ${a.end}`,
          })),
          suggestion: 'Reduce one allocation or move the work to someone on the bench.', link: `/people/${p.id}`,
        });
        break;
      }
    }
  }
  return alerts;
}

/** One alert per deal (not per role): "Falabella: 2 roles open", with the best candidate of each role as evidence. */
export function unfilledRoleAlerts(ctx: RuleContext): Alert[] {
  const { ix, today, params } = ctx;
  const byDeal = new Map<string, { deal: Deal; roles: { role: DealRole; coverage: number }[] }>();
  for (const { deal, role, coverage } of unfilledRoles(ctx, params.days)) {
    const entry = byDeal.get(deal.id) ?? { deal, roles: [] };
    entry.roles.push({ role, coverage });
    byDeal.set(deal.id, entry);
  }

  return [...byDeal.values()].map(({ deal, roles }): Alert => {
    const started = deal.start <= today;
    const worstCoverage = Math.min(...roles.map((r) => r.coverage));
    const period = { start: deal.start > today ? deal.start : today, end: deal.end };
    const evidence = roles.map(({ role, coverage }) => {
      const skill = ix.skill.get(role.skillId)?.name ?? role.skillId;
      const best = rankCandidates(ix, role, deal, ix.snapshot.people, period, Math.round(role.fte * 100), 1)[0];
      return {
        label: `${role.seniority} ${skill} (${Math.round(coverage * 100)}% covered)`,
        value: best ? `best: ${best.person.name}, ${ix.location.get(best.person.locationId)?.name}, match ${best.match.total}` : 'nobody free',
      };
    });
    return {
      key: `unfilled-role:${deal.id}`, ruleId: 'unfilled-role', dealId: deal.id, date: deal.start,
      severity: started && worstCoverage < 0.5 ? 'critical' : 'warning',
      audience: ['staffing_manager', 'account_lead', 'leadership'], accountLeadId: deal.accountLeadId,
      title: `${deal.name}: ${plural(roles.length, 'role')} ${started ? 'open' : `to fill, starts ${deal.start}`}`,
      detail: `${ix.client.get(deal.clientId)?.name}. ${started ? 'The deal has started.' : 'The deal has not started yet.'}`,
      evidence,
      suggestion: 'Prepare a staffing plan: it proposes the best free person for each open role.',
      link: `/deals/${deal.id}`,
    };
  });
}

/** Assignments running today whose match score is below `minScore` (warning) or `criticalScore` (critical). */
export function weakMatchAlerts(ctx: RuleContext): Alert[] {
  const { ix, today, params } = ctx;
  const alerts: Alert[] = [];
  for (const a of ix.snapshot.assignments) {
    if (a.start > today || a.end < today) continue;
    const role = ix.role.get(a.dealRoleId);
    const person = ix.person.get(a.personId);
    const deal = role && ix.deal.get(role.dealId);
    if (!role || !person || !deal) continue;
    const match = scoreMatch(ix, person, role, deal, { start: today, end: a.end });
    if (match.total >= params.minScore) continue;
    alerts.push({
      key: `weak-match:${a.id}`, ruleId: 'weak-match', severity: match.total < params.criticalScore ? 'critical' : 'warning', date: today,
      audience: ['staffing_manager', 'account_lead', 'leadership'], accountLeadId: deal.accountLeadId, locationId: person.locationId,
      title: `${person.name} on ${ix.client.get(deal.clientId)?.name}: match ${match.total}`,
      detail: deal.name,
      evidence: match.notes.map((n) => ({ label: 'Issue', value: n })),
      suggestion: 'Look for a better-fitting replacement or add support.', link: `/deals/${deal.id}`,
    });
  }
  return alerts;
}

/** Demand (signed gaps + weighted pipeline) against free people holding the skill. */
export function skillGapAlerts(ctx: RuleContext): Alert[] {
  const { ix, today, params } = ctx;
  const horizon = addDays(today, params.days);
  const demand = new Map<string, number>();
  for (const deal of ix.snapshot.deals) {
    if (deal.start > horizon || deal.end < today) continue;
    const weight = isPipeline(deal) ? deal.probability : isSigned(deal) ? 1 : 0;
    for (const role of ix.rolesByDeal.get(deal.id) ?? []) {
      const filled = (ix.assignmentsByRole.get(role.id) ?? []).length > 0;
      if (!filled || isPipeline(deal)) demand.set(role.skillId, (demand.get(role.skillId) ?? 0) + weight * role.fte);
    }
  }
  const alerts: Alert[] = [];
  for (const [skillId, need] of demand) {
    const free = ix.snapshot.people.filter((p) => (p.skills[skillId] ?? 0) >= params.minLevel && allocationOnDay(ix, p.id, horizon) < 100);
    if (need <= free.length * 0.8 || need < 1.5) continue;
    const skill = ix.skill.get(skillId)?.name ?? skillId;
    alerts.push({
      key: `skill-gap:${skillId}`, ruleId: 'skill-gap', severity: need > free.length * 1.5 ? 'critical' : 'warning', date: today,
      audience: ['staffing_manager', 'leadership'],
      title: `Skill gap: ${skill}`,
      detail: `Expected demand ${need.toFixed(1)} FTE in the next ${params.days} days against ${free.length} free people with level ${params.minLevel}+.`,
      evidence: [{ label: 'Demand (FTE, weighted)', value: need.toFixed(1) }, { label: `Free people at level ${params.minLevel}+`, value: String(free.length) }],
      suggestion: 'Plan hiring, training or a cross-location loan for this skill.', link: `/planning?skill=${skillId}`, leadershipLink: '/leadership/staffing?dim=skillDomain',
    });
  }
  return alerts;
}

/** Info alert for running remote assignments where the person and the client site share fewer than `minHours` working hours a day. */
export function timezoneAlerts(ctx: RuleContext): Alert[] {
  const { ix, today, params } = ctx;
  const alerts: Alert[] = [];
  for (const a of ix.snapshot.assignments) {
    if (a.start > today || a.end < today) continue;
    const role = ix.role.get(a.dealRoleId);
    const person = ix.person.get(a.personId);
    const deal = role && ix.deal.get(role.dealId);
    const client = deal && ix.client.get(deal.clientId);
    const home = person && ix.location.get(person.locationId);
    if (!deal || !client || !home || deal.mode !== 'remote') continue;
    const hours = overlapHours(home.tz, client.siteTz, today);
    if (hours >= params.minHours) continue;
    alerts.push({
      key: `tz-overlap:${a.id}`, ruleId: 'tz-overlap', severity: 'info', date: today,
      audience: ['staffing_manager'], locationId: person.locationId, accountLeadId: deal.accountLeadId,
      title: `${person.name} (${home.name}) shares ${hours}h/day with ${client.name} (${client.siteCity})`,
      detail: 'Remote assignment with little working-hour overlap.',
      evidence: [{ label: 'Overlap', value: `${hours} hours` }, { label: 'Deal', value: deal.name }],
      suggestion: 'Agree a shifted schedule or swap with someone closer in time zone.', link: `/deals/${deal.id}`,
    });
  }
  return alerts;
}

/** Info alert when an absence of at least `minAbsenceDays` working days, starting within `days`, overlaps a person's assignment. */
export function leaveCollisionAlerts(ctx: RuleContext): Alert[] {
  const { ix, today, params } = ctx;
  const horizon = addDays(today, params.days);
  const alerts: Alert[] = [];
  for (const absence of ix.snapshot.absences) {
    if (absence.end < today || absence.start > horizon) continue;
    if (workingDays('paris', absence) < params.minAbsenceDays) continue;
    const person = ix.person.get(absence.personId);
    const running = (ix.assignmentsByPerson.get(absence.personId) ?? []).find((a) => a.start <= absence.end && a.end >= absence.start);
    if (!person || !running) continue;
    const deal = ix.deal.get(ix.role.get(running.dealRoleId)?.dealId ?? '');
    alerts.push({
      key: `leave-collision:${absence.id}`, ruleId: 'leave-collision', severity: 'info', date: absence.start,
      audience: ['staffing_manager'], locationId: person.locationId, accountLeadId: deal?.accountLeadId,
      title: `${person.name}: ${absence.type} from ${absence.start} to ${absence.end} during an assignment`,
      detail: deal?.name ?? '',
      evidence: [{ label: 'Assignment', value: `${running.start} to ${running.end}` }],
      suggestion: 'Plan cover for the absence.', link: `/people/${person.id}`,
    });
  }
  return alerts;
}
