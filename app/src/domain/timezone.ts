/** Time-zone helpers based on IANA zones (daylight saving is handled by Intl). */
import type { IsoDate } from './types';

const formatters = new Map<string, Intl.DateTimeFormat>();
const offsets = new Map<string, number>();

/** UTC offset of a zone on a given day, in hours (e.g. Paris in winter = 1). Results are memoised. */
export function utcOffsetHours(tz: string, day: IsoDate): number {
  const cacheKey = `${tz}|${day}`;
  const cached = offsets.get(cacheKey);
  if (cached !== undefined) return cached;
  let formatter = formatters.get(tz);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-US', { timeZone: tz, timeZoneName: 'longOffset' });
    formatters.set(tz, formatter);
  }
  const name = formatter.formatToParts(new Date(`${day}T12:00:00Z`)).find((p) => p.type === 'timeZoneName')?.value ?? 'GMT';
  const m = name.match(/GMT([+-])(\d{2}):?(\d{2})?/);
  const hours = m ? (m[1] === '-' ? -1 : 1) * (Number(m[2]) + Number(m[3] ?? 0) / 60) : 0;
  offsets.set(cacheKey, hours);
  return hours;
}

/** Hour (local time) at which every working day starts. */
const WORKDAY_START = 9;
/** Hour (local time) at which every working day ends. */
const WORKDAY_END = 18;

/**
 * Hours per day during which both zones are inside their 09:00-18:00 working window.
 * Paris / New York = 3 h, Singapore / New York = 0 h, same zone = 9 h.
 */
export function overlapHours(tzA: string, tzB: string, day: IsoDate): number {
  const offA = utcOffsetHours(tzA, day);
  const offB = utcOffsetHours(tzB, day);
  // Express both working windows in UTC hours.
  const startA = WORKDAY_START - offA, endA = WORKDAY_END - offA;
  const startB = WORKDAY_START - offB, endB = WORKDAY_END - offB;
  // The windows can be shifted by a whole day (e.g. Singapore vs San Francisco): test -24, 0, +24.
  let best = 0;
  for (const shift of [-24, 0, 24]) {
    best = Math.max(best, Math.min(endA, endB + shift) - Math.max(startA, startB + shift));
  }
  return Math.max(0, best);
}

/** Rough flight duration from the distance between two points (great circle). */
export function estimatedTravelHours(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const toRad = (x: number) => (x * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1), dLon = toRad(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  const km = 2 * R * Math.asin(Math.sqrt(a));
  const AIRPORT_AND_TRANSFER_HOURS = 3;
  const CRUISE_KM_PER_HOUR = 800;
  return km < 150 ? 1.5 : Math.round((km / CRUISE_KM_PER_HOUR + AIRPORT_AND_TRANSFER_HOURS) * 10) / 10;
}
