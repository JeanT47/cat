/** Two open staffing requests, so the Requests page and the "request waiting" alert are not empty on the first launch. */
import type Database from 'better-sqlite3';
import { addDays } from '../domain/dates';
import type { Data } from './scenarios';

const SAMPLE_COUNT = 2;
const ASKED_LOCATIONS = ['london', 'new-york'];

export function writeSampleRequests(db: Database.Database, data: Data, today: string): void {
  const rolesWithoutPeople = data.roles.filter((r) => !data.assignments.some((a) => a.dealRoleId === r.id));
  const insert = db.prepare(
    'INSERT INTO staffing_requests (id, created_at, requested_by, deal_id, description, skill_id, seniority, allocation_pct, start, end, location_id) VALUES (?,?,?,?,?,?,?,?,?,?,?)',
  );
  let written = 0;
  for (const role of rolesWithoutPeople) {
    const deal = data.deals.find((d) => d.id === role.dealId);
    if (!deal || deal.status !== 'active' || written >= SAMPLE_COUNT) continue;
    insert.run(
      `req-seed-${written + 1}`, `${addDays(today, -3 - written)}T09:00:00.000Z`, deal.accountLeadId, deal.id,
      `One ${role.seniority} for ${deal.name}`, role.skillId, role.seniority, Math.round(role.fte * 100),
      today, deal.end, ASKED_LOCATIONS[written],
    );
    written++;
  }
}
