import { describe, expect, it } from 'vitest';
import { freeCapacity, freeFrom, isAvailable, type Booking } from '../availability';

const mission = (start: string, end: string, allocationPct = 100): Booking => ({ start, end, allocationPct, kind: 'mission' });
const absence = (start: string, end: string): Booking => ({ start, end, allocationPct: 100, kind: 'absence' });
const period = { start: '2027-02-01', end: '2027-02-26' };

describe('freeCapacity', () => {
  it('is fully free without any mission', () => {
    expect(freeCapacity([], period).freePct).toBe(100);
  });

  it('subtracts the busiest day, not the average', () => {
    const bookings = [mission('2027-01-01', '2027-12-31', 50), mission('2027-02-15', '2027-02-17', 30)];
    expect(freeCapacity(bookings, period).freePct).toBe(20);
  });

  it('ignores missions outside the period', () => {
    expect(freeCapacity([mission('2026-10-01', '2027-01-31'), mission('2027-03-01', '2027-06-30')], period).freePct).toBe(100);
  });

  it('is zero when a full-time mission covers part of the period', () => {
    expect(freeCapacity([mission('2027-02-10', '2027-02-12')], period).freePct).toBe(0);
  });

  it('counts the weekdays of absence', () => {
    expect(freeCapacity([absence('2027-02-01', '2027-02-05')], period).absentDays).toBe(5);
  });
});

describe('isAvailable', () => {
  it('needs enough free time and not a long absence', () => {
    expect(isAvailable(freeCapacity([mission('2027-01-01', '2027-12-31', 50)], period), 50)).toBe(true);
    expect(isAvailable(freeCapacity([mission('2027-01-01', '2027-12-31', 50)], period), 75)).toBe(false);
    expect(isAvailable(freeCapacity([absence('2027-02-01', '2027-02-17')], period), 50)).toBe(false);
    expect(isAvailable(freeCapacity([absence('2027-02-01', '2027-02-05')], period), 50)).toBe(true);
  });
});

describe('freeFrom', () => {
  it('is the day after the last mission, or today when none remains', () => {
    expect(freeFrom([mission('2026-10-01', '2027-03-10')], '2027-01-11')).toBe('2027-03-11');
    expect(freeFrom([mission('2026-10-01', '2026-12-31')], '2027-01-11')).toBe('2027-01-11');
    expect(freeFrom([], '2027-01-11')).toBe('2027-01-11');
  });
});
