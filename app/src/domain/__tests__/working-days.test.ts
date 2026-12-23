import { describe, expect, it } from 'vitest';
import { workingDays } from '../capacity';
import { addDays, fromDayNumber, isWeekend, toDayNumber, weekday } from '../dates';
import { isPublicHoliday } from '../holidays';

/** The slow, obvious way: look at every day. The fast version must always agree with it. */
function workingDaysByLooping(locationId: string, start: string, end: string): number {
  let count = 0;
  for (let n = toDayNumber(start); n <= toDayNumber(end); n++) {
    const day = fromDayNumber(n);
    if (!isWeekend(day) && !isPublicHoliday(locationId, day)) count++;
  }
  return count;
}

describe('workingDays (fast version)', () => {
  it('gives the same answer as looping over every day', () => {
    const starts = ['2024-12-20', '2025-01-01', '2026-07-13', '2026-12-24', '2027-01-11', '2027-05-01'];
    for (const locationId of ['paris', 'london', 'new-york', 'singapore']) {
      for (const start of starts) {
        for (const length of [0, 1, 2, 6, 7, 8, 30, 100, 400, 800]) {
          const end = addDays(start, length);
          expect(workingDays(locationId, { start, end }), `${locationId} ${start}..${end}`).toBe(workingDaysByLooping(locationId, start, end));
        }
      }
    }
  });

  it('is zero when the period is empty', () => {
    expect(workingDays('paris', { start: '2027-01-11', end: '2027-01-10' })).toBe(0);
  });
});

describe('fast date arithmetic', () => {
  it('gives the same answer as the Date object for every day from 1990 to 2070', () => {
    const DAY_MS = 86_400_000;
    for (let ms = Date.UTC(1990, 0, 1); ms < Date.UTC(2070, 0, 1); ms += DAY_MS) {
      const iso = new Date(ms).toISOString().slice(0, 10);
      const n = Math.floor(ms / DAY_MS);
      if (toDayNumber(iso) !== n || fromDayNumber(n) !== iso || weekday(iso) !== new Date(ms).getUTCDay()) throw new Error(`mismatch on ${iso}`);
    }
  });

  it('keeps NaN for a date that does not exist, as before', () => {
    expect(Number.isNaN(toDayNumber('2027-13-01'))).toBe(true);
    expect(Number.isNaN(toDayNumber('not a date'))).toBe(true);
  });
});
