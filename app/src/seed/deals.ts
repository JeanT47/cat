/** Generates clients, deals (won, lost and pipeline) and the roles each deal asks for. */
import { addDays, addWeekdays, isWeekend, weekdaysIn, toDayNumber } from '../domain/dates';
import { BASE_DAILY_RATE, DEALS_START_FROM, HISTORY_START, REGION_RATE_FACTOR, TODAY, VOLUMES } from './config';
import { CITIES, FICTIONAL_CLIENTS, REAL_CLIENTS, type ClientSeed } from './clients';
import { SCARCE_SKILL } from './reference';
import type { Random } from './random';
import type { Client, Deal, DealRole, DealStatus, DeliveryMode, IsoDate, Seniority } from '../domain/types';

type Theme = 'ai' | 'backend' | 'data' | 'security' | 'onprem' | 'product';

const THEME_WEIGHTS: Record<Theme, number> = { ai: 34, backend: 18, data: 14, security: 10, onprem: 12, product: 12 };

const THEME_SKILLS: Record<Theme, string[]> = {
  ai: ['llm-apps', 'rag', 'agents-mcp', 'prompt-eng', 'llm-eval', 'llmops', 'structured-extraction', 'guardrails', 'fine-tuning', 'inference-serving', 'python'],
  backend: ['python', 'java-kotlin', 'go', 'nodejs', 'api-design', 'databases', 'event-streaming', 'react-ts'],
  data: ['data-eng', 'lakehouse', 'data-governance', 'streaming', 'bi', 'data-pipelines', 'python'],
  security: ['appsec', 'cloud-security', 'iam', 'threat-modelling', 'compliance', 'pentest', 'secure-ai'],
  onprem: ['linux-admin', 'k8s-onprem', 'airgapped', 'virtualisation', 'networking', 'gpu-hpc'],
  product: ['discovery', 'roadmap', 'ux-design', 'react-ts', 'mobile', 'design-systems', 'delivery-mgmt'],
};

const THEME_PROJECTS: Record<Theme, string[]> = {
  ai: ['Customer-service copilot', 'Document extraction platform', 'Internal knowledge assistant', 'LLM rollout', 'AI agent for claims', 'RAG for regulatory search'],
  backend: ['Core API modernisation', 'Event-driven platform', 'Payments integration', 'Platform migration'],
  data: ['Data platform migration', 'Data quality programme', 'Real-time analytics', 'Lakehouse build'],
  security: ['Zero-trust rollout', 'Security hardening', 'Compliance automation', 'Secure AI review'],
  onprem: ['Private cloud build', 'Air-gapped deployment', 'GPU cluster rollout', 'Datacentre exit'],
  product: ['Digital product discovery', 'Mobile app delivery', 'Customer portal', 'Design system rollout'],
};

/** How far ahead of today deals are already signed. */
const SIGNED_HORIZON_DAYS = 210;

const MODE_MIX: Record<DeliveryMode, number> = { remote: 40, 'on-site': 25, hybrid: 35 };
const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

export function generateClients(rnd: Random): Client[] {
  const toClient = (seed: ClientSeed, index: number): Client => {
    const city = CITIES[seed.city];
    if (!city) throw new Error(`Unknown city ${seed.city}`);
    return {
      id: `c${String(index + 1).padStart(3, '0')}`,
      name: seed.name,
      sectorId: seed.sectorId,
      size: seed.size,
      region: city.region,
      country: city.country,
      siteCity: seed.city,
      siteTz: city.tz,
      siteLat: city.lat,
      siteLon: city.lon,
      isReal: seed.isReal,
    };
  };
  return rnd.shuffle([...REAL_CLIENTS, ...FICTIONAL_CLIENTS]).map(toClient);
}

/** Client popularity: a few clients buy a lot, most buy once or twice. */
function clientWeights(rnd: Random, clients: Client[]): Record<string, number> {
  const weights: Record<string, number> = {};
  for (const c of clients) weights[c.id] = Math.exp(rnd.gaussian(0, 0.9));
  const flagship = clients.find((c) => c.name === 'BNP Paribas');
  if (flagship) weights[flagship.id] = 28; // one client above 10% of revenue (demo scenario 8)
  return weights;
}

function pickWeightedClient(rnd: Random, clients: Client[], weights: Record<string, number>): Client {
  const chosen = rnd.weighted(Object.fromEntries(clients.map((c) => [c.id, weights[c.id]])));
  return clients.find((c) => c.id === chosen) as Client;
}

/** Deals start on a working day. */
const nextWorkday = (d: IsoDate): IsoDate => (isWeekend(d) ? nextWorkday(addDays(d, 1)) : d);

function randomStart(rnd: Random): IsoDate {
  const first = toDayNumber(DEALS_START_FROM);
  const today = toDayNumber(TODAY);
  const last = today + SIGNED_HORIZON_DAYS;
  for (;;) {
    const day = rnd.int(first, last);
    const iso = addDays(DEALS_START_FROM, day - first);
    if (iso <= TODAY) return nextWorkday(iso);
    // Few deals are signed far ahead: the chance falls towards zero at the end of the horizon.
    if (rnd.chance(((last - day) / SIGNED_HORIZON_DAYS) ** 0.5)) return nextWorkday(iso);
  }
}

function statusFor(start: IsoDate, end: IsoDate): DealStatus {
  if (end < TODAY) return 'completed';
  return start <= TODAY ? 'active' : 'signed';
}

interface RoleDraft { seniority: Seniority; skillId: string; minLevel: number; fte: number }

function draftRoles(rnd: Random, theme: Theme, teamSize: number): RoleDraft[] {
  const roles: RoleDraft[] = [];
  if (teamSize >= 3) {
    roles.push({ seniority: rnd.chance(0.2) ? 'partner' : 'manager', skillId: rnd.pick(['delivery-mgmt', 'stakeholder-mgmt']), minLevel: 3, fte: rnd.chance(0.25) ? 0.5 : 1 });
  }
  while (roles.length < teamSize) {
    const seniority = rnd.weighted({ junior: 30, mid: 38, senior: 32 }) as Seniority;
    const skillId = theme === 'ai' && rnd.chance(0.05) ? SCARCE_SKILL : rnd.pick(THEME_SKILLS[theme]);
    const minLevel = seniority === 'junior' ? 2 : seniority === 'mid' ? 3 : 4;
    roles.push({ seniority, skillId, minLevel, fte: rnd.chance(0.15) ? 0.5 : 1 });
  }
  return roles;
}

export interface DealBundle { deal: Deal; roles: DealRole[] }

interface DealOptions {
  status?: DealStatus;
  start?: IsoDate;
  client: Client;
  accountLeadId: string;
  /** Multiplier applied to the sale price (below 0.8 gives a loss-making deal). */
  discount?: number;
}

function buildDeal(rnd: Random, id: string, options: DealOptions): DealBundle {
  const theme = rnd.weighted(THEME_WEIGHTS) as Theme;
  const start = options.start ?? randomStart(rnd);
  const duration = clamp(Math.round(Math.exp(rnd.gaussian(Math.log(120), 0.6))), 20, 300);
  const end = addWeekdays(start, duration);
  const teamSize = clamp(Math.round(Math.exp(rnd.gaussian(Math.log(6.3), 0.6))), 1, 25);
  const mode = rnd.weighted(MODE_MIX) as DeliveryMode;
  const discount = options.discount ?? rnd.float(0.92, 1.08);
  const regionFactor = REGION_RATE_FACTOR[options.client.region];

  const roles = draftRoles(rnd, theme, teamSize).map((r, i): DealRole => {
    const onSite = mode === 'remote' ? 0 : mode === 'on-site' ? rnd.int(4, 5) : rnd.int(2, 3);
    const dailyRate = Math.round((BASE_DAILY_RATE[r.seniority] * regionFactor * discount) / 10) * 10;
    return { id: `${id}-r${i + 1}`, dealId: id, seniority: r.seniority, skillId: r.skillId, minLevel: r.minLevel, fte: r.fte, dailyRate, onSiteDaysPerWeek: onSite };
  });

  const deal: Deal = {
    id,
    clientId: options.client.id,
    name: `${options.client.name}: ${rnd.pick(THEME_PROJECTS[theme])}`,
    status: options.status ?? statusFor(start, end),
    valueUsd: 0, // set below from the roles
    daysSold: 0,
    start,
    end,
    mode,
    probability: 1,
    accountLeadId: options.accountLeadId,
    split: [], // filled once people are assigned (see splits.ts)
  };
  recomputeTotals(deal, roles);
  return { deal, roles };
}

/** Deal value and days sold follow from its roles: sum of role rate x FTE x working days. */
export function recomputeTotals(deal: Deal, roles: DealRole[]): void {
  const days = weekdaysIn(deal);
  deal.daysSold = Math.round(roles.reduce((sum, r) => sum + r.fte * days, 0));
  deal.valueUsd = Math.round(roles.reduce((sum, r) => sum + r.fte * days * r.dailyRate, 0) / 100) * 100;
}

export function generateDeals(rnd: Random, clients: Client[], accountLeadOf: Record<string, string>): DealBundle[] {
  const weights = clientWeights(rnd, clients);
  const real = clients.filter((c) => c.isReal);
  const fictional = clients.filter((c) => !c.isReal);
  const bundles: DealBundle[] = [];
  const nextId = () => `d${String(bundles.length + 1).padStart(3, '0')}`;

  // Won deals: mostly real clients; some fictional ones, a share of them sold at a loss.
  for (let i = 0; i < VOLUMES.wonDeals; i++) {
    const useFictional = rnd.chance(0.2);
    const client = pickWeightedClient(rnd, useFictional ? fictional : real, weights);
    const lossMaking = useFictional && rnd.chance(0.35);
    const options = { client, accountLeadId: accountLeadOf[client.id], discount: lossMaking ? rnd.float(0.6, 0.72) : undefined };
    let bundle = buildDeal(rnd, nextId(), options);
    while (bundle.deal.end < HISTORY_START) bundle = buildDeal(rnd, bundle.deal.id, options); // finished before the demo period
    bundles.push(bundle);
  }

  // Lost deals: fictional companies only, never an invented story about a real company.
  for (let i = 0; i < VOLUMES.lostDeals; i++) {
    const client = rnd.pick(fictional);
    const start = nextWorkday(addDays(HISTORY_START, rnd.int(0, toDayNumber(TODAY) - toDayNumber(HISTORY_START) - 30)));
    bundles.push(buildDeal(rnd, nextId(), { client, accountLeadId: accountLeadOf[client.id], status: 'lost', start }));
  }

  // Pipeline: not yet signed, starting in the coming months.
  const stages: Record<'lead' | 'proposal' | 'negotiation', number> = { lead: 35, proposal: 40, negotiation: 25 };
  const probability = { lead: 0.15, proposal: 0.4, negotiation: 0.7 };
  for (let i = 0; i < VOLUMES.pipelineDeals; i++) {
    const client = pickWeightedClient(rnd, rnd.chance(0.8) ? real : fictional, weights);
    const stage = rnd.weighted(stages);
    const start = nextWorkday(addDays(TODAY, rnd.int(7, 240)));
    const bundle = buildDeal(rnd, nextId(), { client, accountLeadId: accountLeadOf[client.id], status: stage, start });
    bundle.deal.probability = probability[stage];
    bundles.push(bundle);
  }
  return bundles;
}
