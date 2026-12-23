/**
 * Free capacity of a person over a period, from their missions and absences. Pure functions, used by the planning page
 * to answer "who could take this work between these dates".
 */
import { addDays, weekdaysIn, overlap } from './dates';
import type { IsoDate, Period } from './types';

/** A mission (with its share of the person's time) or an absence (which takes the whole time). */
export interface Booking {
  start: IsoDate;
  end: IsoDate;
  /** 1..100; ignored for an absence. */
  allocationPct: number;
  kind: 'mission' | 'absence';
}

export interface FreeCapacity {
  /** 0..100: what is left of the person's time on the busiest day of the period. */
  freePct: number;
  /** Weekdays of the period the person is away. */
  absentDays: number;
  /** Weekdays in the period. */
  periodDays: number;
}

/**
 * Free capacity over a period: 100 minus the highest total allocation reached on any day of the period.
 * Absences are counted apart (a person away for most of the period is not available, whatever their missions).
 */
export function freeCapacity(bookings: Booking[], period: Period): FreeCapacity {
  const missions = bookings.filter((b) => b.kind === 'mission' && b.end >= period.start && b.start <= period.end);
  // The total only changes where a mission starts, so it is enough to test the start of the period and each start inside it.
  const checkDays = [period.start, ...missions.map((m) => m.start).filter((d) => d > period.start && d <= period.end)];
  let busiest = 0;
  for (const day of checkDays) {
    const load = missions.filter((m) => m.start <= day && m.end >= day).reduce((sum, m) => sum + m.allocationPct, 0);
    busiest = Math.max(busiest, load);
  }
  let absentDays = 0;
  for (const a of bookings.filter((b) => b.kind === 'absence')) {
    const o = overlap(period, a);
    if (o) absentDays += weekdaysIn(o);
  }
  return { freePct: Math.max(0, 100 - busiest), absentDays, periodDays: weekdaysIn(period) };
}

/** True when the person has at least `minFreePct` free over the period and is not away for more than half of it. */
export function isAvailable(capacity: FreeCapacity, minFreePct: number): boolean {
  return capacity.freePct >= minFreePct && capacity.absentDays * 2 <= Math.max(1, capacity.periodDays);
}

/**
 * First day from which the person has no mission left (today when nothing remains).
 * A person whose last mission ends on the 10th is free from the 11th.
 */
export function freeFrom(bookings: Booking[], today: IsoDate): IsoDate {
  const lastEnd = bookings.filter((b) => b.kind === 'mission' && b.end >= today).map((b) => b.end).sort().pop();
  return lastEnd ? addDays(lastEnd, 1) : today;
}
