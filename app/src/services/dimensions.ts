/**
 * Dimensions the leadership dashboards can be broken down by, and the filters that go with them.
 * "people" dimensions group people (staffing rate); "deal" dimensions group deals (roles filled, revenue).
 */
import type { Index } from '@/domain/index';
import type { Deal, Person } from '@/domain/types';

export type DimensionKey =
  | 'location' | 'staffingManager' | 'seniority' | 'function' | 'skillDomain'
  | 'accountLead' | 'sector' | 'size' | 'region';

export interface Dimension {
  key: DimensionKey;
  label: string;
  kind: 'people' | 'deal';
}

/** Every dimension offered in the dashboards, in the order of the selector. The first one is the default. */
export const DIMENSIONS: Dimension[] = [
  { key: 'location', label: 'Location', kind: 'people' },
  { key: 'staffingManager', label: 'Staffing manager', kind: 'people' },
  { key: 'accountLead', label: 'Account lead', kind: 'deal' },
  { key: 'sector', label: 'Client sector', kind: 'deal' },
  { key: 'size', label: 'Client size', kind: 'deal' },
  { key: 'region', label: 'Client region', kind: 'deal' },
  { key: 'seniority', label: 'Seniority', kind: 'people' },
  { key: 'function', label: 'Function', kind: 'people' },
  { key: 'skillDomain', label: 'Skill domain', kind: 'people' },
];

/** Finds a dimension by key, falling back to the first one (location) for an unknown key. */
export const dimensionOf =(key: string): Dimension => DIMENSIONS.find((d) => d.key === key) ?? DIMENSIONS[0];

export type Filters = Partial<Record<DimensionKey, string>>;

/** Reads the active filters from the URL: one `f_<dimension>` parameter per filter, empty ones ignored. */
export function parseFilters(params: Record<string, string | undefined>): Filters {
  const filters: Filters = {};
  for (const d of DIMENSIONS) {
    const value = params[`f_${d.key}`];
    if (value) filters[d.key] = value;
  }
  return filters;
}

/** The domain of a person's strongest skill, used as their "skill domain". */
function skillDomainOf(ix: Index, p: Person): string {
  const best = Object.entries(p.skills).sort((a, b) => b[1] - a[1])[0];
  return (best && ix.skill.get(best[0])?.domain) || 'Other';
}

/** The group a person belongs to for a people dimension (empty string for a deal dimension). */
export function personGroup(ix: Index, key: DimensionKey, p: Person): string {
  switch (key) {
    case 'location':
    case 'staffingManager': return p.locationId;
    case 'seniority': return p.seniority;
    case 'function': return p.fn;
    case 'skillDomain': return skillDomainOf(ix, p);
    default: return '';
  }
}

/** The group a deal belongs to for a deal dimension (empty string for a people dimension). */
export function dealGroup(ix: Index, key: DimensionKey, d: Deal): string {
  const client = ix.client.get(d.clientId);
  switch (key) {
    case 'accountLead': return d.accountLeadId;
    case 'sector': return client?.sectorId ?? '';
    case 'size': return client?.size ?? '';
    case 'region': return client?.region ?? '';
    default: return '';
  }
}

/** Human-readable name of a group value ("paris" -> "Paris", "al03" -> the lead's name). */
export function groupLabel(ix: Index, key: DimensionKey, value: string): string {
  switch (key) {
    case 'location': return ix.location.get(value)?.name ?? value;
    case 'staffingManager': return ix.snapshot.users.find((u) => u.role === 'staffing_manager' && u.locationId === value)?.name ?? value;
    case 'accountLead': return ix.snapshot.users.find((u) => u.id === value)?.name ?? value;
    case 'sector': return ix.snapshot.sectors.find((s) => s.id === value)?.name ?? value;
    default: return value;
  }
}

/** Keeps the people that match every people filter; deal filters are ignored. */
export function applyPeopleFilters(ix: Index, people: Person[], f: Filters): Person[] {
  return people.filter((p) =>
    (!f.location || p.locationId === f.location) &&
    (!f.staffingManager || p.locationId === f.staffingManager) &&
    (!f.seniority || p.seniority === f.seniority) &&
    (!f.function || p.fn === f.function) &&
    (!f.skillDomain || skillDomainOf(ix, p) === f.skillDomain));
}

/** Keeps the deals that match every deal filter; people filters are ignored. */
export function applyDealFilters(ix: Index, deals: Deal[], f: Filters): Deal[] {
  return deals.filter((d) =>
    (!f.accountLead || d.accountLeadId === f.accountLead) &&
    (!f.sector || dealGroup(ix, 'sector', d) === f.sector) &&
    (!f.size || dealGroup(ix, 'size', d) === f.size) &&
    (!f.region || dealGroup(ix, 'region', d) === f.region));
}

const DRILL_ORDER: DimensionKey[] = ['location', 'accountLead', 'sector', 'seniority', 'function'];

/** Next breakdown to offer after a click on a row: the first level not already used by a filter. */
export function nextDimension(current: DimensionKey, filters: Filters): DimensionKey {
  const used = new Set<string>([current, ...Object.keys(filters)]);
  // "Staffing manager" and "location" describe the same groups, so using one uses both.
  if (used.has('location')) used.add('staffingManager');
  if (used.has('staffingManager')) used.add('location');
  return DRILL_ORDER.find((d) => !used.has(d)) ?? 'seniority';
}
