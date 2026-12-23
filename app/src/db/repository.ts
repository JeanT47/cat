/**
 * Reads the whole reference dataset from SQLite into a Snapshot, which the pure domain functions work on.
 * The snapshot is cached; call invalidateSnapshot() after any write that changes it.
 */
import { db } from './client';
import { buildIndex, type Index } from '../domain/index';
import type {
  Absence, AppUser, Assignment, Client, Deal, DealRole, Location, Person, Sector, Skill, Snapshot, Target, TravelLeg,
} from '../domain/types';

type Row = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

const all = (sql: string): Row[] => db().prepare(sql).all() as Row[];

function loadSnapshot(): Snapshot {
  const today = (db().prepare("SELECT value FROM meta WHERE key = 'today'").get() as Row).value as string;
  return {
    today,
    locations: all('SELECT * FROM locations') as Location[],
    skills: all('SELECT * FROM skills') as Skill[],
    sectors: all('SELECT * FROM sectors') as Sector[],
    people: all('SELECT * FROM people').map((r): Person => ({
      id: r.id, name: r.name, email: r.email, locationId: r.location_id, fn: r.fn, seniority: r.seniority,
      yearsExperience: r.years_experience, background: r.background, contractPct: r.contract_pct,
      dailyCost: r.daily_cost, languages: JSON.parse(r.languages), skills: JSON.parse(r.skills), sectors: JSON.parse(r.sectors),
    })),
    clients: all('SELECT * FROM clients').map((r): Client => ({
      id: r.id, name: r.name, sectorId: r.sector_id, size: r.size, region: r.region, country: r.country,
      siteCity: r.site_city, siteTz: r.site_tz, siteLat: r.site_lat, siteLon: r.site_lon, isReal: r.is_real === 1,
    })),
    deals: all('SELECT * FROM deals').map((r): Deal => ({
      id: r.id, clientId: r.client_id, name: r.name, status: r.status, valueUsd: r.value_usd, daysSold: r.days_sold,
      start: r.start, end: r.end, mode: r.mode, probability: r.probability, accountLeadId: r.account_lead_id,
      split: JSON.parse(r.split),
    })),
    roles: all('SELECT * FROM deal_roles').map((r): DealRole => ({
      id: r.id, dealId: r.deal_id, seniority: r.seniority, skillId: r.skill_id, minLevel: r.min_level,
      fte: r.fte, dailyRate: r.daily_rate, onSiteDaysPerWeek: r.on_site_days_per_week,
    })),
    assignments: all('SELECT * FROM assignments').map((r): Assignment => ({
      id: r.id, personId: r.person_id, dealRoleId: r.deal_role_id, start: r.start, end: r.end, allocationPct: r.allocation_pct,
    })),
    absences: all('SELECT * FROM absences').map((r): Absence => ({
      id: r.id, personId: r.person_id, start: r.start, end: r.end, type: r.type,
    })),
    travel: all('SELECT * FROM travel_legs').map((r): TravelLeg => ({
      id: r.id, personId: r.person_id, assignmentId: r.assignment_id, date: r.date, fromCity: r.from_city, toCity: r.to_city, hours: r.hours,
    })),
    targets: all('SELECT * FROM targets').map((r): Target => ({
      id: r.id, scope: r.scope, metric: r.metric, quarterStart: r.quarter_start, value: r.value,
    })),
    users: all('SELECT * FROM users').map((r): AppUser => ({
      id: r.id, name: r.name, role: r.role, locationId: r.location_id ?? undefined,
    })),
  };
}

/** Kept on `globalThis` so that Next.js dev reloads and separate route bundles share one copy instead of each reloading the database. */
const shared = globalThis as typeof globalThis & { __catsEyeIndex?: Index | null };

/** The indexed dataset used by every page and API route. */
export function getIndex(): Index {
  if (!shared.__catsEyeIndex) shared.__catsEyeIndex = buildIndex(loadSnapshot());
  return shared.__catsEyeIndex;
}

/** Drops the cached index so the next `getIndex()` reloads from the database. Call after any write to reference data. */
export function invalidateSnapshot(): void {
  shared.__catsEyeIndex = null;
}
