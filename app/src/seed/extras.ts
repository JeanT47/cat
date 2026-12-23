/** Users, absences, travel legs, revenue splits and targets: everything around the core staffing data. */
import { addDays, addMonths, addWeekdays, isWeekend, monthStart, quarterOf, toDayNumber } from '../domain/dates';
import { estimatedTravelHours } from '../domain/timezone';
import { HISTORY_START, HEADCOUNT, LOCATION_COST_FACTOR, VOLUMES } from './config';
import { CULTURE_MIX, NAMES, type Culture } from './names';
import { LOCATIONS } from './reference';
import type { Random } from './random';
import type {
  Absence, AppUser, Assignment, Client, Deal, DealRole, Person, Target, TravelLeg,
} from '../domain/types';

/** Account leads, one staffing manager per location and three leadership members. */
export function generateUsers(rnd: Random, usedNames: Set<string>): AppUser[] {
  const users: AppUser[] = [];
  const cultures = Object.keys(NAMES) as Culture[];
  const freshName = (culture: Culture): string => {
    for (;;) {
      const name = `${rnd.pick(NAMES[culture].first)} ${rnd.pick(NAMES[culture].last)}`;
      if (!usedNames.has(name)) { usedNames.add(name); return name; }
    }
  };
  for (let i = 1; i <= VOLUMES.accountLeads; i++) {
    users.push({ id: `al${String(i).padStart(2, '0')}`, name: freshName(rnd.pick(cultures)), role: 'account_lead' });
  }
  for (const location of LOCATIONS) {
    const mix = CULTURE_MIX[location.id] as Record<Culture, number>;
    users.push({ id: `sm-${location.id}`, name: freshName(rnd.weighted(mix)), role: 'staffing_manager', locationId: location.id });
  }
  for (let i = 1; i <= 3; i++) {
    users.push({ id: `lead${i}`, name: freshName(rnd.pick(cultures)), role: 'leadership' });
  }
  return users;
}

/** Each client has one relationship owner (account lead). */
export function accountLeadsByClient(rnd: Random, clients: Client[], users: AppUser[]): Record<string, string> {
  const leads = users.filter((u) => u.role === 'account_lead').map((u) => u.id);
  return Object.fromEntries(clients.map((c) => [c.id, rnd.pick(leads)]));
}

/** Leave, training, sickness and the odd long absence, with summer and Christmas peaks. */
export function generateAbsences(rnd: Random, people: Person[]): Absence[] {
  const absences: Absence[] = [];
  const add = (personId: string, start: string, end: string, type: Absence['type']) =>
    absences.push({ id: `ab${String(absences.length + 1).padStart(4, '0')}`, personId, start, end, type });
  for (const p of people) {
    for (const year of [2025, 2026, 2027]) {
      const summer = addDays(`${year}-07-01`, rnd.int(0, 45));
      add(p.id, nextWorkday(summer), addWeekdays(nextWorkday(summer), rnd.int(5, 12)), 'leave');
      if (rnd.chance(0.7)) {
        const winter = nextWorkday(`${year}-12-${rnd.int(18, 23)}`);
        add(p.id, winter, addWeekdays(winter, rnd.int(3, 6)), 'leave');
      }
      if (rnd.chance(0.5)) {
        const day = nextWorkday(addDays(`${year}-01-15`, rnd.int(0, 300)));
        add(p.id, day, addWeekdays(day, rnd.int(2, 5)), 'training');
      }
      if (rnd.chance(0.3)) {
        const day = nextWorkday(addDays(`${year}-01-15`, rnd.int(0, 330)));
        add(p.id, day, addWeekdays(day, rnd.int(1, 3)), 'sick');
      }
    }
    if (rnd.chance(0.02)) {
      const day = nextWorkday(addDays(HISTORY_START, rnd.int(60, 700)));
      add(p.id, day, addWeekdays(day, 60), 'parental');
    }
  }
  return absences;
}

const nextWorkday = (d: string): string => (isWeekend(d) ? nextWorkday(addDays(d, 1)) : d);

/** On-site and hybrid assignments create trips between the person's home city and the client site. */
export function generateTravel(
  people: Person[], clients: Client[], deals: Deal[], roles: DealRole[], assignments: Assignment[],
): TravelLeg[] {
  const personById = new Map(people.map((p) => [p.id, p]));
  const clientById = new Map(clients.map((c) => [c.id, c]));
  const dealById = new Map(deals.map((d) => [d.id, d]));
  const roleById = new Map(roles.map((r) => [r.id, r]));
  const home = new Map(LOCATIONS.map((l) => [l.id, l]));
  const legs: TravelLeg[] = [];

  for (const a of assignments) {
    const person = personById.get(a.personId);
    const role = roleById.get(a.dealRoleId);
    const deal = role && dealById.get(role.dealId);
    const client = deal && clientById.get(deal.clientId);
    const base = person && home.get(person.locationId);
    if (!person || !role || !deal || !client || !base || deal.mode === 'remote') continue;
    const hours = estimatedTravelHours(base.lat, base.lon, client.siteLat, client.siteLon);
    if (hours <= 1.5) continue; // same city: no trip
    const add = (date: string, from: string, to: string) =>
      legs.push({ id: `t${String(legs.length + 1).padStart(5, '0')}`, personId: person.id, assignmentId: a.id, date, fromCity: from, toCity: to, hours });
    add(a.start, base.name, client.siteCity);
    if (deal.mode === 'hybrid') {
      // Alternate fortnights on site: a return and an outbound trip every 28 days.
      for (let d = addDays(a.start, 14); d < a.end && legs.length < 100_000; d = addDays(d, 28)) {
        add(d, client.siteCity, base.name);
        if (addDays(d, 14) < a.end) add(addDays(d, 14), base.name, client.siteCity);
      }
    }
    add(a.end, client.siteCity, base.name);
  }
  return legs;
}

/** Revenue of each deal is attributed to locations in proportion to the people who delivered it, with some deals sold elsewhere. */
export function computeSplits(rnd: Random, deals: Deal[], roles: DealRole[], assignments: Assignment[], people: Person[]): void {
  const locationOf = new Map(people.map((p) => [p.id, p.locationId]));
  const dealOfRole = new Map(roles.map((r) => [r.id, r.dealId]));
  const days = new Map<string, Map<string, number>>();
  for (const a of assignments) {
    const dealId = dealOfRole.get(a.dealRoleId);
    const loc = locationOf.get(a.personId);
    if (!dealId || !loc) continue;
    const perLocation = days.get(dealId) ?? new Map<string, number>();
    perLocation.set(loc, (perLocation.get(loc) ?? 0) + (toDayNumber(a.end) - toDayNumber(a.start) + 1) * a.allocationPct);
    days.set(dealId, perLocation);
  }
  for (const deal of deals) {
    const perLocation = days.get(deal.id);
    const entries = perLocation ? [...perLocation.entries()] : [[rnd.pick(LOCATIONS).id, 1] as [string, number]];
    const total = entries.reduce((s, [, d]) => s + d, 0);
    let split = entries.map(([locationId, d]) => ({ locationId, pct: Math.round((d / total) * 100) }));
    // Some deals are sold by a location other than the one delivering: 20% of the value goes to the selling location.
    if (rnd.chance(0.25)) {
      const seller = rnd.pick(LOCATIONS).id;
      split = split.map((s) => ({ ...s, pct: Math.round(s.pct * 0.8) }));
      const existing = split.find((s) => s.locationId === seller);
      if (existing) existing.pct += 20;
      else split.push({ locationId: seller, pct: 20 });
    }
    // Rounding fix so the split always sums to 100.
    const sum = split.reduce((s, x) => s + x.pct, 0);
    split[0].pct += 100 - sum;
    deal.split = split.filter((s) => s.pct > 0);
  }
}

const TARGET_BASE_DAILY_RATE = 1330;

/** Quarterly targets: staffing rate, revenue, daily rate and margin, per location and globally. */
export function generateTargets(rnd: Random): Target[] {
  const targets: Target[] = [];
  const staffing: Record<string, number> = { paris: 0.85, london: 0.82, 'new-york': 0.8, 'san-francisco': 0.8, singapore: 0.78 };
  const add = (scope: string, metric: Target['metric'], quarterStart: string, value: number) =>
    targets.push({ id: `tg${targets.length + 1}`, scope, metric, quarterStart, value });

  let q = quarterOf('2025-01-01').start;
  while (q <= '2028-01-01') {
    let globalRevenue = 0;
    for (const loc of LOCATIONS) {
      const rate = Math.round(TARGET_BASE_DAILY_RATE * LOCATION_COST_FACTOR[loc.id]);
      const revenue = Math.round((HEADCOUNT[loc.id] * 62 * staffing[loc.id] * rate * rnd.float(0.97, 1.05)) / 10_000) * 10_000;
      globalRevenue += revenue;
      add(loc.id, 'staffing_rate', q, staffing[loc.id]);
      add(loc.id, 'revenue', q, revenue);
      add(loc.id, 'daily_rate', q, rate);
      add(loc.id, 'margin_pct', q, 0.35);
    }
    add('global', 'staffing_rate', q, 0.81);
    add('global', 'revenue', q, globalRevenue);
    add('global', 'margin_pct', q, 0.35);
    q = monthStart(addMonths(q, 3));
  }
  return targets;
}
