/** Every number that shapes the demo data lives here, so nothing is hidden inside the generators. */
export const SEED = 2027;

/** "Today" is fixed so the demo never ages. */
export const TODAY = '2027-01-11';

/** First day of the period the demo covers (history). */
export const HISTORY_START = '2025-01-01';

/** Deals may start earlier so that staffing is already at full speed on the first day of history. */
export const DEALS_START_FROM = '2024-07-01';

export const VOLUMES = {
  people: 400,
  wonDeals: 285,
  lostDeals: 15,
  pipelineDeals: 50,
  accountLeads: 24,
} as const;

/** Number of people per home location (total 400, deliberately not round). */
export const HEADCOUNT: Record<string, number> = {
  paris: 104,
  london: 83,
  'new-york': 97,
  'san-francisco': 63,
  singapore: 53,
};

export const SENIORITY_MIX = { junior: 35, mid: 30, senior: 20, manager: 10, partner: 5 } as const;

export const FUNCTION_MIX = {
  'FDE - Backend': 19,
  'FDE - Frontend': 11,
  'FDE - AI / LLM': 22,
  'FDE - Security': 9,
  'FDE - On-premise / Infra': 12,
  'FDE - Data': 11,
  'Product / Engagement manager': 16,
} as const;

export const PART_TIME_SHARE = 0.1;

/** Daily sale rate by seniority in USD, before regional adjustment. */
export const BASE_DAILY_RATE = { junior: 900, mid: 1200, senior: 1600, manager: 2000, partner: 2800 } as const;

/** Daily fully-loaded cost by seniority in USD, before location adjustment (dummy salary bands). */
export const BASE_DAILY_COST = { junior: 545, mid: 710, senior: 910, manager: 1135, partner: 1540 } as const;

export const LOCATION_COST_FACTOR: Record<string, number> = {
  paris: 1.0, london: 1.08, 'new-york': 1.22, 'san-francisco': 1.3, singapore: 0.88,
};

export const REGION_RATE_FACTOR = {
  'North America': 1.15, Europe: 1.0, 'Asia-Pacific': 0.95, 'Middle East & Africa': 1.05, 'Latin America': 0.9,
} as const;

