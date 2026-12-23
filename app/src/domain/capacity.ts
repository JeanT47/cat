/**
 * Availability and allocation, the base of every staffing number.
 *
 * Definitions (docs/01, section 4.3):
 *   available days = working days of the person's location x contract % - absences
 *   allocated days = working days covered by assignments x contract % x allocation %
 *   staffing rate  = allocated (capped at available) / available
 */
import { overlap, weekdaysIn } from './dates';
import { weekdayHolidaysIn } from './holidays';
import type { Index } from './index';
import type { Assignment, Period, Person } from './types';

/** Working days (Monday-Friday, no public holiday) of a location inside a period. */
export function workingDays(locationId: string, period: Period): number {
  return weekdaysIn(period) - weekdayHolidaysIn(locationId, period);
}

/** Days a person can work in the period: working days minus absences, scaled by contract % (an 80% contract gives 0.8 per day). */
export function availableDays(ix: Index, person: Person, period: Period): number {
  const base = workingDays(person.locationId, period);
  let absent = 0;
  for (const a of ix.absencesByPerson.get(person.id) ?? []) {
    const o = overlap(period, a);
    if (o) absent += workingDays(person.locationId, o);
  }
  return Math.max(0, base - absent) * (person.contractPct / 100);
}

/** Days one assignment uses inside the period: working days x contract % x allocation %. */
export function allocatedDaysFor(person: Person, a: Assignment, period: Period): number {
  const o = overlap(period, a);
  if (!o) return 0;
  return workingDays(person.locationId, o) * (person.contractPct / 100) * (a.allocationPct / 100);
}

/** Allocated days of a person; `include` can restrict the count to some assignments (e.g. those of selected deals). */
export function allocatedDays(ix: Index, person: Person, period: Period, include?: (a: Assignment) => boolean): number {
  let total = 0;
  for (const a of ix.assignmentsByPerson.get(person.id) ?? []) {
    if (!include || include(a)) total += allocatedDaysFor(person, a, period);
  }
  return total;
}

/** Allocation (percent of capacity) of a person on one given day; above 100 means over-allocated. */
export function allocationOnDay(ix: Index, personId: string, day: string): number {
  let pct = 0;
  for (const a of ix.assignmentsByPerson.get(personId) ?? []) {
    if (a.start <= day && day <= a.end) pct += a.allocationPct;
  }
  return pct;
}
