/**
 * What the language models cost to run: tokens per action, monthly volumes, cost for a set of prices.
 *
 * The token counts are ESTIMATES (characters / 4, measured on the real prompts, tool descriptions and tool answers of this app,
 * accuracy about +/- 30%). Once a key is set, the exact numbers come from the `usage` field of each Mistral answer (not logged yet).
 * No price is stored here: Mistral's prices change, so they are typed on the page from the account's price list.
 */

/** The kind of model an action runs on. */
export type ModelTier = 'large' | 'flash' | 'nano' | 'embed';

export const TIER_LABEL: Record<ModelTier, string> = {
  large: 'Mistral Large (strongest)',
  flash: 'Mistral Flash (fast, cheaper)',
  nano: 'Mistral Nano (smallest, cheapest)',
  embed: 'Mistral Embed (search by meaning)',
};

export interface RunAction {
  id: 'chat-simple' | 'chat-complex' | 'ingest-email' | 'ingest-meeting' | 'small-task' | 'search';
  label: string;
  /** Tokens sent to the model (all rounds added up) and tokens it writes, for one action. */
  input: number;
  output: number;
  /** Why the count is what it is. */
  why: string;
  /** Model proposed for this action, and the models that make sense for it. */
  tier: ModelTier;
  tiers: ModelTier[];
  /** True when the app already does it; false when it is planned. */
  built: boolean;
}

export const ACTIONS: RunAction[] = [
  {
    id: 'chat-simple', label: 'Assistant: simple question', input: 3800, output: 250, tier: 'large', tiers: ['large', 'flash'], built: true,
    why: 'Two calls to the model: the first sends the rules (~330) and the tool descriptions (~980) and asks for a tool; the second sends all that again plus the tool answer (~1,000) and writes the reply.',
  },
  {
    id: 'chat-complex', label: 'Assistant: question needing 3 tools', input: 12000, output: 500, tier: 'large', tiers: ['large', 'flash'], built: true,
    why: 'Four calls; each one resends the rules, the tool descriptions and every earlier tool answer, so the input grows with each round (at most 5 rounds).',
  },
  {
    id: 'ingest-email', label: 'Inbox: read one email', input: 4000, output: 250, tier: 'flash', tiers: ['large', 'flash', 'nano'], built: true,
    why: 'One call: instructions (~350), the list of deals and people the model may name (~3,200 for a manager, ~340 for an account lead) and the email (~400). The answer is a short JSON.',
  },
  {
    id: 'ingest-meeting', label: 'Inbox: read one meeting transcript (1 hour)', input: 14000, output: 500, tier: 'flash', tiers: ['large', 'flash', 'nano'], built: true,
    why: 'One call, like an email, but a one-hour transcript is about 10,000 tokens of speech.',
  },
  {
    id: 'small-task', label: 'Small task: short summary, alert wording, filter from a sentence', input: 700, output: 150, tier: 'nano', tiers: ['flash', 'nano'], built: false,
    why: 'Planned uses with a short prompt and a short answer: reword an alert, summarise one deal, turn "free Python people in Paris in March" into planning filters.',
  },
  {
    id: 'search', label: 'Search by meaning (one query)', input: 20, output: 0, tier: 'embed', tiers: ['embed'], built: true,
    why: 'A query is about 20 tokens. Profiles and missions are turned into vectors once (below), then only changed items are sent again.',
  },
];

/** One-off cost of indexing, measured on the synthetic data: 400 profiles of ~98 tokens, 335 missions of ~80, 1,032 roles of open deals of ~39. */
export const INDEXING_TOKENS = 400 * 98 + 335 * 80 + 1032 * 39;

export interface Usage {
  users: number;
  workingDays: number;
  chatPerUserPerDay: number;
  /** Share of the chat questions that need several tools, 0..1. */
  complexShare: number;
  emailsPerWeek: number;
  meetingsPerWeek: number;
  smallTasksPerUserPerDay: number;
  searchesPerUserPerDay: number;
}

/** A small pilot: 12 people who each ask 8 questions a day, a quarter of them complex. */
export const PILOT_USAGE: Usage = {
  users: 12, workingDays: 21, chatPerUserPerDay: 8, complexShare: 0.25,
  emailsPerWeek: 40, meetingsPerWeek: 8, smallTasksPerUserPerDay: 10, searchesPerUserPerDay: 20,
};

const WEEKS_PER_MONTH = 52 / 12;

/** How many times each action runs in a month. */
export function monthlyVolumes(u: Usage): Record<RunAction['id'], number> {
  const questions = u.users * u.chatPerUserPerDay * u.workingDays;
  return {
    'chat-simple': questions * (1 - u.complexShare),
    'chat-complex': questions * u.complexShare,
    'ingest-email': u.emailsPerWeek * WEEKS_PER_MONTH,
    'ingest-meeting': u.meetingsPerWeek * WEEKS_PER_MONTH,
    'small-task': u.users * u.smallTasksPerUserPerDay * u.workingDays,
    search: u.users * u.searchesPerUserPerDay * u.workingDays,
  };
}

export interface TierTokens { input: number; output: number }

/** Tokens per month for each model, given which model runs each action. */
export function monthlyTokens(u: Usage, tierOf: Record<RunAction['id'], ModelTier>): Record<ModelTier, TierTokens> {
  const totals: Record<ModelTier, TierTokens> = {
    large: { input: 0, output: 0 }, flash: { input: 0, output: 0 }, nano: { input: 0, output: 0 }, embed: { input: 0, output: 0 },
  };
  const volumes = monthlyVolumes(u);
  for (const action of ACTIONS) {
    const t = totals[tierOf[action.id]];
    t.input += volumes[action.id] * action.input;
    t.output += volumes[action.id] * action.output;
  }
  return totals;
}

/** US dollars per million tokens, as read from the price list. */
export interface TierPrice { input: number; output: number }

/** Cost of the monthly tokens per model and in total; a model with no price counts as unknown (null). */
export function monthlyCost(tokens: Record<ModelTier, TierTokens>, prices: Partial<Record<ModelTier, TierPrice>>): { perTier: Record<ModelTier, number | null>; total: number } {
  const perTier = { large: null, flash: null, nano: null, embed: null } as Record<ModelTier, number | null>;
  let total = 0;
  for (const tier of Object.keys(tokens) as ModelTier[]) {
    const price = prices[tier];
    if (!price) continue;
    perTier[tier] = (tokens[tier].input * price.input + tokens[tier].output * price.output) / 1e6;
    total += perTier[tier] as number;
  }
  return { perTier, total };
}
