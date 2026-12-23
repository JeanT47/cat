import { describe, expect, it } from 'vitest';
import { availableDays, allocatedDays } from '../capacity';
import { addWeekdays, quarterOf, weekdaysIn } from '../dates';
import { rankCandidates, scoreMatch } from '../match';
import { dealRevenue, revenueFigures, varianceSplit } from '../revenue';
import { staffingFigures } from '../staffing';
import { overlapHours } from '../timezone';
import { assignment, deal, makeIndex, person, role } from './fixture';

const week = { start: '2027-01-04', end: '2027-01-08' };

describe('dates', () => {
  it('counts weekdays and skips weekends', () => {
    expect(weekdaysIn(week)).toBe(5);
    expect(weekdaysIn({ start: '2027-01-04', end: '2027-01-10' })).toBe(5);
  });
  it('addWeekdays lands on the right working day', () => {
    expect(addWeekdays('2027-01-04', 5)).toBe('2027-01-08');
    expect(addWeekdays('2027-01-04', 6)).toBe('2027-01-11');
  });
  it('finds the quarter of a date', () => {
    expect(quarterOf('2027-02-15')).toEqual({ start: '2027-01-01', end: '2027-03-31' });
  });
});

describe('time zones', () => {
  it('computes working-hour overlap, including daylight saving', () => {
    expect(overlapHours('Europe/Paris', 'Europe/Paris', '2027-01-15')).toBe(9);
    expect(overlapHours('Europe/Paris', 'Europe/London', '2027-01-15')).toBe(8);
    expect(overlapHours('Europe/Paris', 'America/New_York', '2027-01-15')).toBe(3);
    expect(overlapHours('Asia/Singapore', 'America/New_York', '2027-01-15')).toBe(0);
  });
});

describe('capacity and staffing rate', () => {
  it('a full-time person fully allocated is 100% staffed', () => {
    const ix = makeIndex();
    const p = ix.snapshot.people[0];
    expect(availableDays(ix, p, week)).toBe(5);
    expect(allocatedDays(ix, p, week)).toBe(5);
    expect(staffingFigures(ix, [p], week).rate).toBe(1);
  });
  it('part-time contracts and allocation percentages scale the days', () => {
    const ix = makeIndex({ people: [person({ contractPct: 80 })], assignments: [assignment({ allocationPct: 50 })] });
    const p = ix.snapshot.people[0];
    expect(availableDays(ix, p, week)).toBe(4);
    expect(allocatedDays(ix, p, week)).toBe(2);
    expect(staffingFigures(ix, [p], week).rate).toBe(0.5);
  });
  it('absences reduce availability and public holidays are not working days', () => {
    const ix = makeIndex({ absences: [{ id: 'ab1', personId: 'p1', start: '2027-01-05', end: '2027-01-06', type: 'leave' }] });
    expect(availableDays(ix, ix.snapshot.people[0], week)).toBe(3);
    const newYear = makeIndex();
    expect(availableDays(newYear, newYear.snapshot.people[0], { start: '2027-01-01', end: '2027-01-01' })).toBe(0);
  });
  it('over-allocation does not count as extra staffing', () => {
    const ix = makeIndex({ assignments: [assignment(), assignment({ id: 'a2' })] });
    expect(staffingFigures(ix, ix.snapshot.people, week).rate).toBe(1);
  });
});

describe('match score', () => {
  it('rewards a person with the required skill and seniority', () => {
    const ix = makeIndex();
    const good = scoreMatch(ix, ix.snapshot.people[0], ix.snapshot.roles[0], ix.snapshot.deals[0], week);
    expect(good.parts.skill).toBeGreaterThanOrEqual(85);
    expect(good.parts.seniority).toBe(100);
  });
  it('penalises a missing skill and a seniority gap, and explains why', () => {
    const weak = person({ id: 'p2', seniority: 'junior', skills: { python: 0 } });
    const ix = makeIndex({ people: [weak], assignments: [] });
    const result = scoreMatch(ix, weak, ix.snapshot.roles[0], ix.snapshot.deals[0], week);
    expect(result.parts.skill).toBe(0);
    expect(result.parts.seniority).toBeLessThan(100);
    expect(result.notes.join(' ')).toContain('No Python skill');
  });
  it('low time-zone overlap lowers the location score of a remote role', () => {
    const singapore = person({ id: 'p3', locationId: 'singapore' });
    const ix = makeIndex({ people: [person(), singapore], assignments: [] });
    const paris = scoreMatch(ix, ix.snapshot.people[0], ix.snapshot.roles[0], ix.snapshot.deals[0]);
    const far = scoreMatch(ix, singapore, ix.snapshot.roles[0], ix.snapshot.deals[0]);
    expect(far.parts.location).toBeLessThan(paris.parts.location);
  });
  it('only proposes people who still have capacity', () => {
    const free = person({ id: 'p2' });
    const ix = makeIndex({ people: [person(), free] });
    const ranked = rankCandidates(ix, ix.snapshot.roles[0], ix.snapshot.deals[0], ix.snapshot.people, week, 100);
    expect(ranked.map((c) => c.person.id)).toEqual(['p2']);
  });
});

describe('revenue', () => {
  it('a fully staffed role earns days x rate, an empty role earns nothing', () => {
    const ix = makeIndex({ roles: [role(), role({ id: 'r2', dailyRate: 2000 })] });
    expect(dealRevenue(ix, ix.snapshot.deals[0], week)).toBe(5 * 1500);
  });
  it('margin subtracts the cost of the days delivered', () => {
    const ix = makeIndex();
    const f = revenueFigures(ix, ix.snapshot.deals, week);
    expect(f.revenue).toBe(7500);
    expect(f.cost).toBe(5000);
    expect(f.marginPct).toBeCloseTo(1 / 3);
  });
  it('revenue of a location follows the deal split', () => {
    const split = deal({ split: [{ locationId: 'paris', pct: 60 }, { locationId: 'singapore', pct: 40 }] });
    const ix = makeIndex({ deals: [split] });
    expect(revenueFigures(ix, ix.snapshot.deals, week, 'singapore').revenue).toBe(3000);
  });
  it('splits a revenue gap into volume and rate effects that add up to the gap', () => {
    const v = varianceSplit(900_000, 600, 1_000_000, 1500);
    expect(v.volumeEffect + v.rateEffect).toBeCloseTo(v.gap);
    expect(v.gap).toBe(-100_000);
  });
});
