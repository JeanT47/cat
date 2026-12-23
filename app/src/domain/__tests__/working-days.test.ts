import { describe, expect, it } from 'vitest';
import { workingDays } from '../capacity';
import { addDays, fromDayNumber, isWeekend, toDayNumber } from '../dates';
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
