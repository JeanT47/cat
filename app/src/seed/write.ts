/** Writes the generated dataset into SQLite, one prepared statement per table. */
import type Database from 'better-sqlite3';
import type { SkillDefinition } from '../llm/default-skills';
import type { Snapshot } from '../domain/types';

export function writeAll(db: Database.Database, d: Snapshot, skills: SkillDefinition[]): void {
  const insert = <T>(sql: string, rows: T[], values: (row: T) => unknown[]) => {
    const stmt = db.prepare(sql);
    for (const row of rows) stmt.run(...values(row));
  };

  db.transaction(() => {
    insert('INSERT INTO meta VALUES (?, ?)', [['today', d.today]], (r) => r);
    insert('INSERT INTO locations VALUES (?,?,?,?,?,?)', d.locations, (l) => [l.id, l.name, l.country, l.tz, l.lat, l.lon]);
    insert('INSERT INTO skills VALUES (?,?,?)', d.skills, (s) => [s.id, s.name, s.domain]);
    insert('INSERT INTO sectors VALUES (?,?)', d.sectors, (s) => [s.id, s.name]);
    insert('INSERT INTO people VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)', d.people, (p) => [
      p.id, p.name, p.email, p.locationId, p.fn, p.seniority, p.yearsExperience, p.background, p.contractPct, p.dailyCost,
      JSON.stringify(p.languages), JSON.stringify(p.skills), JSON.stringify(p.sectors),
    ]);
    insert('INSERT INTO clients VALUES (?,?,?,?,?,?,?,?,?,?,?)', d.clients, (c) => [
      c.id, c.name, c.sectorId, c.size, c.region, c.country, c.siteCity, c.siteTz, c.siteLat, c.siteLon, c.isReal ? 1 : 0,
    ]);
    insert('INSERT INTO deals VALUES (?,?,?,?,?,?,?,?,?,?,?,?)', d.deals, (x) => [
      x.id, x.clientId, x.name, x.status, x.valueUsd, x.daysSold, x.start, x.end, x.mode, x.probability, x.accountLeadId, JSON.stringify(x.split),
    ]);
    insert('INSERT INTO deal_roles VALUES (?,?,?,?,?,?,?,?)', d.roles, (r) => [r.id, r.dealId, r.seniority, r.skillId, r.minLevel, r.fte, r.dailyRate, r.onSiteDaysPerWeek]);
    insert('INSERT INTO assignments VALUES (?,?,?,?,?,?)', d.assignments, (a) => [a.id, a.personId, a.dealRoleId, a.start, a.end, a.allocationPct]);
    insert('INSERT INTO absences VALUES (?,?,?,?,?)', d.absences, (a) => [a.id, a.personId, a.start, a.end, a.type]);
    insert('INSERT INTO travel_legs VALUES (?,?,?,?,?,?,?)', d.travel, (t) => [t.id, t.personId, t.assignmentId, t.date, t.fromCity, t.toCity, t.hours]);
    insert('INSERT INTO targets VALUES (?,?,?,?,?)', d.targets, (t) => [t.id, t.scope, t.metric, t.quarterStart, t.value]);
    insert('INSERT INTO users VALUES (?,?,?,?)', d.users, (u) => [u.id, u.name, u.role, u.locationId ?? null]);
    insert(
      'INSERT INTO llm_skills (id, name, description, instructions, allowed_tools, allowed_roles, owner, version, status) VALUES (?,?,?,?,?,?,?,?,?)',
      skills,
      (s) => [s.id, s.name, s.description, s.instructions, JSON.stringify(s.allowedTools), JSON.stringify(s.allowedRoles), 'system', 1, 'published'],
    );
  })();
}
