/** Lookup of targets (docs/06, section 5). */
import type { IsoDate, Snapshot, TargetMetric } from './types';

/** Target for a scope (e.g. a location id), metric and quarter, or undefined when none is set. */
export function targetValue(s: Snapshot, scope: string, metric: TargetMetric, quarterStart: IsoDate): number | undefined {
  return s.targets.find((t) => t.scope === scope && t.metric === metric && t.quarterStart === quarterStart)?.value;
}

/** Staffing-rate target (0..1) for a scope and quarter, or undefined when none is set. */
export const staffingTarget = (s: Snapshot, scope: string, quarterStart: IsoDate): number | undefined =>
  targetValue(s, scope, 'staffing_rate', quarterStart);

export type TargetStatus = 'on-track' | 'at-risk' | 'off-track';

/** On track when at or above target, at risk up to 5 points below, off track beyond. */
export function targetStatus(actual: number, target: number | undefined): TargetStatus {
  if (target === undefined || actual >= target) return 'on-track';
  return target - actual <= 0.05 ? 'at-risk' : 'off-track';
}
