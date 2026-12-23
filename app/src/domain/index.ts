/** Lookup tables built once from a Snapshot, so domain functions do not rescan arrays. */
import type {
  Absence, Assignment, Client, Deal, DealRole, Location, Person, Skill, Snapshot, TravelLeg,
} from './types';

export interface Index {
  snapshot: Snapshot;
  location: Map<string, Location>;
  person: Map<string, Person>;
  skill: Map<string, Skill>;
  client: Map<string, Client>;
  deal: Map<string, Deal>;
  role: Map<string, DealRole>;
  rolesByDeal: Map<string, DealRole[]>;
  assignmentsByPerson: Map<string, Assignment[]>;
  assignmentsByRole: Map<string, Assignment[]>;
  absencesByPerson: Map<string, Absence[]>;
  travelByPerson: Map<string, TravelLeg[]>;
}

function groupBy<T>(items: T[], key: (item: T) => string): Map<string, T[]> {
  const map = new Map<string, T[]>();
  for (const item of items) {
    const k = key(item);
    const list = map.get(k);
    if (list) list.push(item);
    else map.set(k, [item]);
  }
  return map;
}

const byId = <T extends { id: string }>(items: T[]): Map<string, T> => new Map(items.map((i) => [i.id, i]));

/** Builds the lookup tables (by id, and grouped by deal, role or person) for a snapshot. */
export function buildIndex(snapshot: Snapshot): Index {
  return {
    snapshot,
    location: byId(snapshot.locations),
    person: byId(snapshot.people),
    skill: byId(snapshot.skills),
    client: byId(snapshot.clients),
    deal: byId(snapshot.deals),
    role: byId(snapshot.roles),
    rolesByDeal: groupBy(snapshot.roles, (r) => r.dealId),
    assignmentsByPerson: groupBy(snapshot.assignments, (a) => a.personId),
    assignmentsByRole: groupBy(snapshot.assignments, (a) => a.dealRoleId),
    absencesByPerson: groupBy(snapshot.absences, (a) => a.personId),
    travelByPerson: groupBy(snapshot.travel, (t) => t.personId),
  };
}
