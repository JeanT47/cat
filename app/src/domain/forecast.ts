/**
 * Contract-end forecast (docs/01 Q2, docs/02 section 5.4): explicit rules, no statistics.
 * For every deal ending soon, estimate the chance it is extended and how many people would come back to the bench.
 */
import { addDays } from './dates';
import type { Index } from './index';
import { dealCost, dealRevenue, isPipeline, isSigned } from './revenue';
import type { Deal, IsoDate, Person } from './types';

export interface RollOff {
  deal: Deal;
  clientName: string;
  end: IsoDate;
  people: Person[];
  extensionProbability: number;
  /** Plain-language reasons behind the probability. */
  reasons: string[];
  /** People expected back on the bench: headcount x (1 - probability). */
  expectedBench: number;
}

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

/**
 * Chance (0.05 to 0.9) that a deal is extended, with the reasons. Starts at 0.35, then adds for a repeat client,
 * an Enterprise client, a margin above 30% and a follow-up pipeline deal (which otherwise subtracts).
 */
export function extensionProbability(ix: Index, deal: Deal): { value: number; reasons: string[] } {
  const client = ix.client.get(deal.clientId);
  const reasons: string[] = [];
  let p = 0.35;
  const otherDeals = ix.snapshot.deals.filter((d) => d.clientId === deal.clientId && d.id !== deal.id && isSigned(d));
  if (otherDeals.length >= 2) { p += 0.15; reasons.push('Repeat client (2+ other deals)'); }
  if (client?.size === 'Enterprise') { p += 0.1; reasons.push('Enterprise client'); }
  const full = { start: deal.start, end: deal.end };
  const revenue = dealRevenue(ix, deal, full);
  if (revenue > 0 && (revenue - dealCost(ix, deal, full)) / revenue > 0.3) { p += 0.1; reasons.push('Healthy margin'); }
  const hasFollowUp = ix.snapshot.deals.some((d) => d.clientId === deal.clientId && isPipeline(d) && d.start >= addDays(deal.end, -60));
  if (hasFollowUp) { p += 0.2; reasons.push('Follow-up deal in the pipeline'); } else { p -= 0.15; reasons.push('Nothing in the pipeline for this client'); }
  return { value: clamp(Math.round(p * 100) / 100, 0.05, 0.9), reasons };
}

/** Deals ending between `from` and `to` (inclusive), soonest first. */
export function rollOffs(ix: Index, from: IsoDate, to: IsoDate, locationId?: string): RollOff[] {
  const result: RollOff[] = [];
  for (const deal of ix.snapshot.deals) {
    if (!isSigned(deal) || deal.status === 'completed' || deal.end < from || deal.end > to) continue;
    const people = peopleOnDeal(ix, deal, deal.end).filter((p) => !locationId || p.locationId === locationId);
    if (people.length === 0) continue;
    const { value, reasons } = extensionProbability(ix, deal);
    result.push({
      deal,
      clientName: ix.client.get(deal.clientId)?.name ?? deal.clientId,
      end: deal.end,
      people,
      extensionProbability: value,
      reasons,
      expectedBench: Math.round(people.length * (1 - value) * 10) / 10,
    });
  }
  return result.sort((a, b) => a.end.localeCompare(b.end));
}

/** People assigned to the deal on a given day. */
function peopleOnDeal(ix: Index, deal: Deal, day: IsoDate): Person[] {
  const people = new Map<string, Person>();
  for (const role of ix.rolesByDeal.get(deal.id) ?? []) {
    for (const a of ix.assignmentsByRole.get(role.id) ?? []) {
      const person = ix.person.get(a.personId);
      if (person && a.start <= day && day <= a.end) people.set(person.id, person);
    }
  }
  return [...people.values()];
}
