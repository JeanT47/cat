/**
 * Weekly demand series: how many people clients asked for, week after week.
 *
 * The unit is FTE (full-time equivalent): one role with `fte = 1` that runs for a whole working week counts 1.
 * These series are what a forecasting model learns from (docs/10, section 3).
 * Only won deals (signed, active, completed) count; for weeks after today they are the commitments already signed.
 */
import { addDays, maxDate, minDate, overlap, toDayNumber, weekdaysIn } from './dates';
import type { Index } from './index';
import { isPipeline, isSigned } from './revenue';
import type { Deal, DealRole, IsoDate, Person } from './types';

/** Key of the series that holds everything, used when the demand is not split. */
export const TOTAL = 'total';

export type DemandSplit = 'total' | 'skillDomain' | 'location';

/** The series a role of a deal feeds, with the share of the role that goes to each (shares sum to 1). */
export function demandKeys(ix: Index, split: DemandSplit, deal: Deal, role: DealRole): { key: string; share: number }[] {
  switch (split) {
    case 'total': return [{ key: TOTAL, share: 1 }];
    case 'skillDomain': return [{ key: ix.skill.get(role.skillId)?.domain ?? 'Other', share: 1 }];
    case 'location': return deal.split.map((s) => ({ key: s.locationId, share: s.pct / 100 }));
  }
}

/**
 * FTE demand per week for each series. `weeks` are Mondays; each value is the FTE-days of the week divided by 5.
 * `include` chooses the deals (signed deals by default); `weight` scales a deal (the chance of signing for pipeline deals).
 */
export function weeklyDemand(
  ix: Index,
  weeks: IsoDate[],
  split: DemandSplit,
  include: (d: Deal) => boolean = isSigned,
  weight: (d: Deal) => number = () => 1,
): Map<string, number[]> {
  const series = new Map<string, number[]>();
  const slot = (key: string): number[] => {
    let values = series.get(key);
    if (!values) series.set(key, (values = weeks.map(() => 0)));
    return values;
  };
  if (weeks.length === 0) return series;
  // Day numbers are compared instead of date strings, and the working days of a deal in a week are counted once per deal, not once per role.
  const weekFirst = weeks.map(toDayNumber);
  const horizon = { start: weeks[0], end: addDays(weeks[weeks.length - 1], 6) };

  for (const deal of ix.snapshot.deals) {
    if (!include(deal) || !overlap(horizon, deal)) continue;
    const roles = ix.rolesByDeal.get(deal.id) ?? [];
    if (roles.length === 0) continue;
    const dealFirst = toDayNumber(deal.start);
    const dealLast = toDayNumber(deal.end);
    const share = weight(deal);
    for (let i = 0; i < weeks.length; i++) {
      if (weekFirst[i] > dealLast || weekFirst[i] + 6 < dealFirst) continue;
      const days = weekdaysIn({ start: maxDate(weeks[i], deal.start), end: minDate(addDays(weeks[i], 6), deal.end) });
      if (days === 0) continue;
      for (const role of roles) {
        const fte = (role.fte * days * share) / 5;
        for (const { key, share: part } of demandKeys(ix, split, deal, role)) slot(key)[i] += fte * part;
      }
    }
  }
  return series;
}

/** FTE demand of the pipeline deals (lead, proposal, negotiation), weighted by the chance of signing. */
export const weeklyPipelineDemand = (ix: Index, weeks: IsoDate[], split: DemandSplit): Map<string, number[]> =>
  weeklyDemand(ix, weeks, split, isPipeline, (d) => d.probability);

/** FTE capacity of the people today, per series (contract percentage / 100 for each person). */
export function currentCapacityFte(people: Person[], groupOf: (p: Person) => string): Map<string, number> {
  const capacity = new Map<string, number>();
  for (const p of people) capacity.set(groupOf(p), (capacity.get(groupOf(p)) ?? 0) + p.contractPct / 100);
  return capacity;
}
