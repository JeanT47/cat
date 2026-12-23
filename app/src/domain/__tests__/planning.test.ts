import { describe, expect, it } from 'vitest';
import { assignLanes, classifyMission } from '../planning';

describe('classifyMission', () => {
  const today = '2027-01-11';
  it('tells where a mission stands today', () => {
    expect(classifyMission(today, '2026-10-01', '2026-12-31')).toBe('past');
    expect(classifyMission(today, '2027-01-20', '2027-06-30')).toBe('starting-soon');
    expect(classifyMission(today, '2027-03-01', '2027-06-30')).toBe('later');
    expect(classifyMission(today, '2026-10-01', '2027-01-25')).toBe('ending-soon');
    expect(classifyMission(today, '2026-10-01', '2027-06-30')).toBe('running');
  });

  it('counts the limits of the 30-day window as soon', () => {
    expect(classifyMission(today, '2027-02-10', '2027-09-01')).toBe('starting-soon'); // today + 30 days
    expect(classifyMission(today, '2027-02-11', '2027-09-01')).toBe('later');
    expect(classifyMission(today, '2026-10-01', '2027-02-10')).toBe('ending-soon');
    expect(classifyMission(today, '2026-10-01', '2027-02-11')).toBe('running');
  });

  it('a mission that starts and ends inside the window counts as starting soon', () => {
    expect(classifyMission(today, '2027-01-15', '2027-01-30')).toBe('starting-soon');
  });
});

describe('assignLanes', () => {
  it('keeps separate periods on one lane and stacks overlapping ones', () => {
    const { lanes, laneCount } = assignLanes([
      { start: '2027-01-01', end: '2027-01-31' },
      { start: '2027-02-01', end: '2027-02-28' },
      { start: '2027-01-15', end: '2027-02-10' },
    ]);
    expect(lanes[0]).toBe(0);
    expect(lanes[1]).toBe(0);
    expect(lanes[2]).toBe(1);
    expect(laneCount).toBe(2);
  });

  it('gives at least one lane, even with nothing to draw', () => {
    expect(assignLanes([])).toEqual({ lanes: [], laneCount: 1 });
  });

  it('two periods touching on the same day overlap', () => {
    const { lanes } = assignLanes([{ start: '2027-01-01', end: '2027-01-10' }, { start: '2027-01-10', end: '2027-01-20' }]);
    expect(lanes).toEqual([0, 1]);
  });
});
