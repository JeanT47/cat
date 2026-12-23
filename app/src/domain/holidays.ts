/**
 * Public holidays per home location, kept deliberately small: fixed-date holidays only.
 * Good enough for realistic staffing rates in a demo; a real version would use a holiday calendar.
 */
import { isWeekdayNumber, toDayNumber } from './dates';
import type { IsoDate, Period } from './types';

/** "MM-DD" per location id. */
const FIXED_HOLIDAYS: Record<string, string[]> = {
  paris: ['01-01', '05-01', '05-08', '07-14', '08-15', '11-01', '11-11', '12-25'],
  london: ['01-01', '12-25', '12-26'],
  'new-york': ['01-01', '07-04', '11-11', '12-25'],
  'san-francisco': ['01-01', '07-04', '11-11', '12-25'],
  singapore: ['01-01', '05-01', '08-09', '12-25'],
};

/** True when the day is a fixed-date public holiday of the location (false for unknown locations). */
export function isPublicHoliday(locationId: string, day: IsoDate): boolean {
  return (FIXED_HOLIDAYS[locationId] ?? []).includes(day.slice(5));
}

/** Number of public holidays of the location that fall on a Monday-Friday inside the inclusive period. */
export function weekdayHolidaysIn(locationId: string, period: Period): number {
  const first = toDayNumber(period.start);
  const last = toDayNumber(period.end);
  let count = 0;
  for (let year = Number(period.start.slice(0, 4)); year <= Number(period.end.slice(0, 4)); year++) {
    for (const monthDay of FIXED_HOLIDAYS[locationId] ?? []) {
      const n = toDayNumber(`${year}-${monthDay}`);
      if (n >= first && n <= last && isWeekdayNumber(n)) count++;
    }
  }
  return count;
}
