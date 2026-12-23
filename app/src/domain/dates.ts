/**
 * Calendar helpers. Everything works on ISO day strings ("2027-03-15") and plain UTC arithmetic,
 * so results never depend on the machine's time zone.
 */
import type { IsoDate, Period } from './types';

const DAY_MS = 86_400_000;

/** Number of whole days since 1970-01-01 (UTC) for an ISO date. */
export const toDayNumber = (d: IsoDate): number => Math.floor(Date.parse(`${d}T00:00:00Z`) / DAY_MS);
/** Inverse of `toDayNumber`: the ISO date for a day count since 1970-01-01. */
export const fromDayNumber = (n: number): IsoDate => new Date(n * DAY_MS).toISOString().slice(0, 10);

/** The date n calendar days after d (n may be negative). */
export const addDays = (d: IsoDate, n: number): IsoDate => fromDayNumber(toDayNumber(d) + n);

/** The date n calendar months after d, keeping the day of month (a day missing in the target month rolls over, so 31 Jan + 1 month lands in early March). */
export function addMonths(d: IsoDate, n: number): IsoDate {
  const date = new Date(`${d}T00:00:00Z`);
  date.setUTCMonth(date.getUTCMonth() + n);
  return date.toISOString().slice(0, 10);
}

/** 0 = Sunday ... 6 = Saturday. */
export const weekday = (d: IsoDate): number => new Date(`${d}T00:00:00Z`).getUTCDay();
/** True for Saturday and Sunday. */
export const isWeekend = (d: IsoDate): boolean => weekday(d) === 0 || weekday(d) === 6;

/** The later of two ISO dates. */
export const maxDate = (a: IsoDate, b: IsoDate): IsoDate => (a > b ? a : b);
/** The earlier of two ISO dates. */
export const minDate = (a: IsoDate, b: IsoDate): IsoDate => (a < b ? a : b);

/** Overlap of two inclusive periods, or null when they do not touch. */
export function overlap(a: Period, b: Period): Period | null {
  const start = maxDate(a.start, b.start);
  const end = minDate(a.end, b.end);
  return start <= end ? { start, end } : null;
}

/** Weekdays (Monday to Friday) in an inclusive period, ignoring public holidays. */
export function weekdaysIn(p: Period): number {
  const first = toDayNumber(p.start);
  const total = toDayNumber(p.end) - first + 1;
  if (total <= 0) return 0;
  // Whole weeks hold exactly 5 weekdays; only the 0-6 leftover days need a look.
  const fullWeeks = Math.floor(total / 7);
  let count = fullWeeks * 5;
  for (let n = first + fullWeeks * 7; n < first + total; n++) if (isWeekdayNumber(n)) count++;
  return count;
}

/** True when the day count since 1970-01-01 falls on Monday to Friday (1970-01-01 was a Thursday). */
export const isWeekdayNumber = (n: number): boolean => {
  const wd = (((n + 4) % 7) + 7) % 7; // 0 = Sunday
  return wd !== 0 && wd !== 6;
};

/** First day of the calendar quarter containing d (e.g. 2027-05-12 gives 2027-04-01). */
export function quarterStart(d: IsoDate): IsoDate {
  const [y, m] = d.split('-').map(Number);
  const q = Math.floor((m - 1) / 3) * 3 + 1;
  return `${y}-${String(q).padStart(2, '0')}-01`;
}

/** The calendar quarter containing d, as an inclusive period from its first to its last day. */
export function quarterOf(d: IsoDate): Period {
  const start = quarterStart(d);
  return { start, end: addDays(addMonths(start, 3), -1) };
}

/** Quarter name for display, e.g. "Q2 2027". */
export function quarterLabel(d: IsoDate): string {
  const [y, m] = d.split('-').map(Number);
  return `Q${Math.floor((m - 1) / 3) + 1} ${y}`;
}

/** First day of the month containing d. */
export function monthStart(d: IsoDate): IsoDate {
  return `${d.slice(0, 7)}-01`;
}

/** First day of every month touched by the period, in order (the month of `start` included). */
export function monthsBetween(p: Period): IsoDate[] {
  const months: IsoDate[] = [];
  for (let m = monthStart(p.start); m <= p.end; m = addMonths(m, 1)) months.push(m);
  return months;
}

/** Short month name for charts, e.g. "Mar 27". */
export function monthLabel(d: IsoDate): string {
  return new Date(`${d}T00:00:00Z`).toLocaleDateString('en-GB', { month: 'short', year: '2-digit', timeZone: 'UTC' });
}

/** Monday of the week containing d. */
export function weekStart(d: IsoDate): IsoDate {
  const wd = weekday(d);
  return addDays(d, wd === 0 ? -6 : 1 - wd);
}

/** Monday of every week touched by the period, in order (the week of `start` included). */
export function weeksBetween(p: Period): IsoDate[] {
  const weeks: IsoDate[] = [];
  for (let w = weekStart(p.start); w <= p.end; w = addDays(w, 7)) weeks.push(w);
  return weeks;
}

/** The day reached after n weekdays (Monday-Friday) starting from d; n >= 1 returns d when n is 1. */
export function addWeekdays(d: IsoDate, n: number): IsoDate {
  let day = d;
  let left = n - 1;
  while (left > 0) {
    day = addDays(day, 1);
    if (!isWeekend(day)) left--;
  }
  return day;
}
