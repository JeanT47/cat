/**
 * Pure helpers of the planning view: what state a mission is in today, and how to stack
 * overlapping missions of one person on separate lanes. No I/O.
 */
import { addDays } from './dates';
import type { IsoDate } from './types';

/** A mission is "soon" when it starts or ends within this many days. */
export const SOON_DAYS = 30;

/** Where a mission stands relative to today. */
export type PlanStatus = 'starting-soon' | 'ending-soon' | 'running' | 'later' | 'past';

/**
 * Status of a mission on `today`:
 * - past: already finished
 * - starting-soon / later: not started yet, starts within SOON_DAYS or after
 * - ending-soon / running: in progress, ends within SOON_DAYS or later
 * A mission that both starts and ends within the window counts as starting soon.
 */
export function classifyMission(today: IsoDate, start: IsoDate, end: IsoDate, soonDays = SOON_DAYS): PlanStatus {
  if (end < today) return 'past';
  const limit = addDays(today, soonDays);
  if (start > today) return start <= limit ? 'starting-soon' : 'later';
  return end <= limit ? 'ending-soon' : 'running';
}

/**
 * Gives each period a lane (0, 1, 2...) so that periods overlapping in time never share a lane.
 * The result has the same order as the input.
 */
export function assignLanes(periods: { start: IsoDate; end: IsoDate }[]): { lanes: number[]; laneCount: number } {
  const order = periods.map((_, i) => i).sort((a, b) => periods[a].start.localeCompare(periods[b].start) || periods[a].end.localeCompare(periods[b].end));
  const laneEnds: IsoDate[] = [];
  const lanes = new Array<number>(periods.length).fill(0);
  for (const i of order) {
    let lane = laneEnds.findIndex((end) => end < periods[i].start);
    if (lane === -1) {
      lane = laneEnds.length;
      laneEnds.push(periods[i].end);
    } else {
      laneEnds[lane] = periods[i].end;
    }
    lanes[i] = lane;
  }
  return { lanes, laneCount: Math.max(1, laneEnds.length) };
}
