/**
 * Builds data/cats-eye.db from scratch with fake data: `npm run seed`.
 * The same seed always gives the same database.
 */
import { createDatabase, DEFAULT_DB_PATH } from '../db/client';
import { DEFAULT_SKILLS } from '../llm/default-skills';
import { SEED, TODAY } from './config';
import { generateClients, generateDeals } from './deals';
import {
  accountLeadsByClient, computeSplits, generateAbsences, generateTargets, generateTravel, generateUsers,
} from './extras';
import { generatePeople } from './people';
import { Random } from './random';
import { LOCATIONS, SECTORS, SKILLS } from './reference';
import { printReport } from './report';
import { writeSampleRequests } from './requests';
import {
  plantBadMatch, plantLowStaffingLocation, plantOverAllocation, plantPerfectFitPipeline, plantRollOffCluster, plantSkillShortage, type Data,
} from './scenarios';
import { assignPeople } from './staffing';
import { writeAll } from './write';

const rnd = new Random(SEED);

const people = generatePeople(rnd);
const users = generateUsers(rnd, new Set(people.map((p) => p.name)));
const clients = generateClients(rnd);
const bundles = generateDeals(rnd, clients, accountLeadsByClient(rnd, clients, users));
const absences = generateAbsences(rnd, people);

const base = { today: TODAY, locations: LOCATIONS, skills: SKILLS, sectors: SECTORS, people, clients, absences, travel: [], targets: [], users };
const data: Data = {
  people,
  deals: bundles.map((b) => b.deal),
  roles: bundles.flatMap((b) => b.roles),
  assignments: assignPeople(rnd, base, bundles),
};

plantOverAllocation(rnd, data);
plantBadMatch(rnd, data);
plantPerfectFitPipeline(data, plantRollOffCluster(data));
plantSkillShortage(rnd, data);
plantLowStaffingLocation(rnd, data);

computeSplits(rnd, data.deals, data.roles, data.assignments, people);
const travel = generateTravel(people, clients, data.deals, data.roles, data.assignments);
const targets = generateTargets(rnd);

const db = createDatabase(DEFAULT_DB_PATH);
writeAll(db, { ...base, ...data, travel, targets }, DEFAULT_SKILLS);
writeSampleRequests(db, data, TODAY);
db.close();

printReport();
