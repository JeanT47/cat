/** Generates the 400 fictional people of the demo. */
import { BASE_DAILY_COST, FUNCTION_MIX, HEADCOUNT, LOCATION_COST_FACTOR, PART_TIME_SHARE, SENIORITY_MIX } from './config';
import { CULTURE_MIX, NAMES, type Culture } from './names';
import { FUNCTION_SKILLS, LOCATIONS, SCARCE_SKILL, SECTORS, SKILLS } from './reference';
import type { Random } from './random';
import type { Person, PersonFunction, Seniority } from '../domain/types';

const YEARS: Record<Seniority, [number, number]> = {
  junior: [1, 3], mid: [3, 6], senior: [6, 11], manager: [9, 16], partner: [14, 25],
};

/** Typical skill level of a core skill by seniority. */
const CORE_LEVEL: Record<Seniority, number> = { junior: 2, mid: 3, senior: 4, manager: 3, partner: 3 };

const BACKGROUNDS = [
  'Ex-consultancy (strategy and technology)', 'Ex-big-tech software engineer', 'Startup founder turned engineer',
  'Bank technology department', 'Defence and aerospace engineering', 'Research lab (PhD)', 'System integrator',
  'Open-source maintainer', 'Telecom operator engineering', 'Public-sector digital service', 'Industrial automation',
];
const DEGREES = ['MSc Computer Science', 'Engineering school graduate', 'MBA', 'PhD in machine learning', 'BSc Mathematics', 'Bootcamp and self-taught'];

const LANGUAGES: Record<string, string[]> = {
  paris: ['French', 'English'], london: ['English'], 'new-york': ['English'], 'san-francisco': ['English'], singapore: ['English'],
};
const EXTRA_LANGUAGES = ['Spanish', 'German', 'Mandarin', 'Italian', 'Arabic', 'Portuguese', 'Japanese', 'Hindi'];

const clampLevel = (n: number) => Math.min(5, Math.max(1, n));

function makeName(rnd: Random, locationId: string, used: Set<string>): string {
  const culture = rnd.weighted(CULTURE_MIX[locationId] as Record<Culture, number>) as Culture;
  for (let attempt = 0; attempt < 50; attempt++) {
    const name = `${rnd.pick(NAMES[culture].first)} ${rnd.pick(NAMES[culture].last)}`;
    if (!used.has(name)) {
      used.add(name);
      return name;
    }
  }
  throw new Error('Not enough distinct names');
}

const emailOf = (name: string, taken: Set<string>): string => {
  const base = name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z ]/g, '').trim().replace(/ +/g, '.');
  let email = `${base}@catseye-demo.example`;
  for (let i = 2; taken.has(email); i++) email = `${base}${i}@catseye-demo.example`;
  taken.add(email);
  return email;
};

function makeSkills(rnd: Random, fn: PersonFunction, seniority: Seniority): Record<string, number> {
  const profile = FUNCTION_SKILLS[fn];
  const skills: Record<string, number> = {};
  const base = CORE_LEVEL[seniority];
  for (const id of rnd.shuffle(profile.core).slice(0, rnd.int(3, Math.min(5, profile.core.length)))) {
    skills[id] = clampLevel(base + rnd.int(-1, 1) + (rnd.chance(0.15) ? 1 : 0));
  }
  for (const id of rnd.shuffle(profile.secondary).slice(0, rnd.int(2, 4))) {
    skills[id] = clampLevel(base - 1 + rnd.int(-1, 1));
  }
  for (const skill of rnd.shuffle(SKILLS).slice(0, rnd.int(1, 3))) {
    if (!(skill.id in skills)) skills[skill.id] = rnd.int(1, 2);
  }
  return skills;
}

function makeSectors(rnd: Random, years: number): Record<string, number> {
  const sectors: Record<string, number> = {};
  for (const sector of rnd.shuffle(SECTORS).slice(0, rnd.int(1, 4))) {
    sectors[sector.id] = rnd.int(1, Math.max(1, Math.min(years, 8)));
  }
  return sectors;
}

export function generatePeople(rnd: Random): Person[] {
  const people: Person[] = [];
  const usedNames = new Set<string>();
  const usedEmails = new Set<string>();

  for (const location of LOCATIONS) {
    for (let i = 0; i < HEADCOUNT[location.id]; i++) {
      const seniority = rnd.weighted(SENIORITY_MIX) as Seniority;
      const leaning = (seniority === 'manager' || seniority === 'partner') && rnd.chance(0.75);
      const fn = leaning ? 'Product / Engagement manager' : (rnd.weighted(FUNCTION_MIX) as PersonFunction);
      const [minYears, maxYears] = YEARS[seniority];
      const yearsExperience = rnd.int(minYears, maxYears);
      const name = makeName(rnd, location.id, usedNames);
      const partTime = rnd.chance(PART_TIME_SHARE);
      const languages = [...LANGUAGES[location.id]];
      if (rnd.chance(0.45)) languages.push(rnd.pick(EXTRA_LANGUAGES));

      people.push({
        id: `p${String(people.length + 1).padStart(3, '0')}`,
        name,
        email: emailOf(name, usedEmails),
        locationId: location.id,
        fn,
        seniority,
        yearsExperience,
        background: `${rnd.pick(BACKGROUNDS)}; ${rnd.pick(DEGREES)}`,
        contractPct: partTime ? rnd.pick([80, 60, 50]) : 100,
        dailyCost: Math.round(BASE_DAILY_COST[seniority] * LOCATION_COST_FACTOR[location.id] * rnd.float(0.93, 1.07)),
        languages,
        skills: makeSkills(rnd, fn, seniority),
        sectors: makeSectors(rnd, yearsExperience),
      });
    }
  }
  restrictScarceSkill(rnd, people);
  return people;
}

/** On-prem / air-gapped LLM deployment is rare: about ten people, none in London (demo scenario 6). */
function restrictScarceSkill(rnd: Random, people: Person[]): void {
  for (const p of people) delete p.skills[SCARCE_SKILL];
  const pool = people.filter(
    (p) => p.locationId !== 'london' && (p.fn === 'FDE - AI / LLM' || p.fn === 'FDE - On-premise / Infra') && p.seniority !== 'junior',
  );
  for (const p of rnd.shuffle(pool).slice(0, 10)) p.skills[SCARCE_SKILL] = rnd.int(3, 5);
}
