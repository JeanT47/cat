/** A tiny hand-checkable dataset shared by the domain tests. */
import { buildIndex } from '../index';
import type { Assignment, Deal, DealRole, Person, Snapshot } from '../types';

export const person = (over: Partial<Person> = {}): Person => ({
  id: 'p1', name: 'Test Person', email: 'p1@example.test', locationId: 'paris', fn: 'FDE - Backend', seniority: 'senior',
  yearsExperience: 8, background: '', contractPct: 100, dailyCost: 1000, languages: ['English'],
  skills: { python: 4 }, sectors: { banking: 3 }, ...over,
});

export const deal = (over: Partial<Deal> = {}): Deal => ({
  id: 'd1', clientId: 'c1', name: 'Test deal', status: 'active', valueUsd: 0, daysSold: 0,
  start: '2027-01-04', end: '2027-01-08', mode: 'remote', probability: 1, accountLeadId: 'al01', split: [{ locationId: 'paris', pct: 100 }], ...over,
});

export const role = (over: Partial<DealRole> = {}): DealRole => ({
  id: 'r1', dealId: 'd1', seniority: 'senior', skillId: 'python', minLevel: 3, fte: 1, dailyRate: 1500, onSiteDaysPerWeek: 0, ...over,
});

export const assignment = (over: Partial<Assignment> = {}): Assignment => ({
  id: 'a1', personId: 'p1', dealRoleId: 'r1', start: '2027-01-04', end: '2027-01-08', allocationPct: 100, ...over,
});

/** 2027-01-04 is a Monday: the week 4-8 January has five working days in Paris. */
export function makeIndex(parts: Partial<Snapshot> = {}) {
  const snapshot: Snapshot = {
    today: '2027-01-04',
    locations: [
      { id: 'paris', name: 'Paris', country: 'France', tz: 'Europe/Paris', lat: 48.86, lon: 2.35 },
      { id: 'singapore', name: 'Singapore', country: 'Singapore', tz: 'Asia/Singapore', lat: 1.35, lon: 103.82 },
    ],
    skills: [{ id: 'python', name: 'Python', domain: 'Back end' }],
    sectors: [{ id: 'banking', name: 'Banking' }],
    people: [person()],
    clients: [{
      id: 'c1', name: 'Test Bank', sectorId: 'banking', size: 'Enterprise', region: 'Europe', country: 'France',
      siteCity: 'Paris', siteTz: 'Europe/Paris', siteLat: 48.86, siteLon: 2.35, isReal: false,
    }],
    deals: [deal()],
    roles: [role()],
    assignments: [assignment()],
    absences: [], travel: [], targets: [], users: [],
    ...parts,
  };
  return buildIndex(snapshot);
}
