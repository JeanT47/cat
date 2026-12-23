/**
 * Core business types of Cat's-Eye.
 * Dates are calendar days written as ISO strings ("2027-03-15"), local to the place they refer to.
 * All data is synthetic.
 */

export type IsoDate = string;

export type Seniority = 'junior' | 'mid' | 'senior' | 'manager' | 'partner';
/** Seniority levels from lowest to highest; the position in this list is used to measure the gap between two levels. */
export const SENIORITIES:Seniority[] = ['junior', 'mid', 'senior', 'manager', 'partner'];

export type PersonFunction =
  | 'FDE - Backend'
  | 'FDE - Frontend'
  | 'FDE - AI / LLM'
  | 'FDE - Security'
  | 'FDE - On-premise / Infra'
  | 'FDE - Data'
  | 'Product / Engagement manager';

export type ClientSize = 'SMB' | 'Mid-market' | 'Enterprise';
export type ClientRegion = 'North America' | 'Latin America' | 'Europe' | 'Middle East & Africa' | 'Asia-Pacific';

export type DealStatus = 'lead' | 'proposal' | 'negotiation' | 'signed' | 'active' | 'completed' | 'lost';
export type DeliveryMode = 'remote' | 'on-site' | 'hybrid';

export interface Location {
  id: string; // "paris"
  name: string;
  country: string;
  tz: string; // IANA zone, e.g. "Europe/Paris"
  lat: number;
  lon: number;
}

export interface Skill {
  id: string;
  name: string;
  domain: string;
}

export interface Sector {
  id: string;
  name: string;
}

export interface Person {
  id: string;
  name: string;
  email: string;
  locationId: string;
  fn: PersonFunction;
  seniority: Seniority;
  yearsExperience: number;
  background: string;
  /** Percentage of a full-time week the person works (100, 80, 60...). */
  contractPct: number;
  /** Dummy daily cost in USD. Leadership only. */
  dailyCost: number;
  languages: string[];
  /** skillId -> level 1..5 */
  skills: Record<string, number>;
  /** sectorId -> years of experience */
  sectors: Record<string, number>;
}

export interface Client {
  id: string;
  name: string;
  sectorId: string;
  size: ClientSize;
  region: ClientRegion;
  country: string;
  siteCity: string;
  siteTz: string;
  siteLat: number;
  siteLon: number;
  /** false for the fictional companies used for lost / unprofitable stories. */
  isReal: boolean;
}

export interface LocationSplit {
  locationId: string;
  pct: number;
}

export interface Deal {
  id: string;
  clientId: string;
  name: string;
  status: DealStatus;
  valueUsd: number;
  daysSold: number;
  start: IsoDate;
  end: IsoDate;
  mode: DeliveryMode;
  /** For pipeline deals: chance of signing, 0..1. 1 for signed deals. */
  probability: number;
  accountLeadId: string;
  /** How the deal's revenue is attributed to locations. Sums to 100. */
  split: LocationSplit[];
}

export interface DealRole {
  id: string;
  dealId: string;
  seniority: Seniority;
  skillId: string;
  minLevel: number;
  fte: number;
  /** Sold daily rate in USD for this role. */
  dailyRate: number;
  /** On-site days per week (0 for remote). */
  onSiteDaysPerWeek: number;
}

export interface Assignment {
  id: string;
  personId: string;
  dealRoleId: string;
  start: IsoDate;
  end: IsoDate;
  /** Share of the person's capacity used, 1..100. */
  allocationPct: number;
}

export type AbsenceType = 'leave' | 'training' | 'sick' | 'parental';

export interface Absence {
  id: string;
  personId: string;
  start: IsoDate;
  end: IsoDate;
  type: AbsenceType;
}

export interface TravelLeg {
  id: string;
  personId: string;
  assignmentId: string;
  date: IsoDate;
  fromCity: string;
  toCity: string;
  hours: number;
}

export type TargetMetric = 'staffing_rate' | 'revenue' | 'daily_rate' | 'margin_pct';

export interface Target {
  id: string;
  /** "global" or a location id. */
  scope: string;
  metric: TargetMetric;
  /** First day of the quarter the target applies to. */
  quarterStart: IsoDate;
  value: number;
}

export type Role = 'account_lead' | 'staffing_manager' | 'leadership';

export interface AppUser {
  id: string;
  name: string;
  role: Role;
  /** Staffing manager: the location he allocates. */
  locationId?: string;
}

/** Everything the domain needs, loaded once from the database. */
export interface Snapshot {
  today: IsoDate;
  locations: Location[];
  skills: Skill[];
  sectors: Sector[];
  people: Person[];
  clients: Client[];
  deals: Deal[];
  roles: DealRole[];
  assignments: Assignment[];
  absences: Absence[];
  travel: TravelLeg[];
  targets: Target[];
  users: AppUser[];
}

export interface Period {
  start: IsoDate;
  end: IsoDate; // inclusive
}
