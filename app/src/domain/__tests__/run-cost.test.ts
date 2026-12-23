import { describe, expect, it } from 'vitest';
import { ACTIONS, PILOT_USAGE, monthlyCost, monthlyTokens, monthlyVolumes, type ModelTier, type RunAction } from '../run-cost';

const defaultTiers = Object.fromEntries(ACTIONS.map((a) => [a.id, a.tier])) as Record<RunAction['id'], ModelTier>;

describe('monthlyVolumes', () => {
  it('splits the chat questions between simple and complex', () => {
    const v = monthlyVolumes({ ...PILOT_USAGE, users: 10, chatPerUserPerDay: 10, workingDays: 20, complexShare: 0.25 });
    expect(v['chat-simple'] + v['chat-complex']).toBe(2000);
    expect(v['chat-complex']).toBe(500);
  });

  it('turns weekly emails and meetings into monthly ones', () => {
    const v = monthlyVolumes({ ...PILOT_USAGE, emailsPerWeek: 12, meetingsPerWeek: 3 });
    expect(v['ingest-email']).toBeCloseTo(52);
    expect(v['ingest-meeting']).toBeCloseTo(13);
  });
});

describe('monthlyTokens and monthlyCost', () => {
  it('adds each action to the model that runs it', () => {
    const usage = { ...PILOT_USAGE, users: 1, workingDays: 1, chatPerUserPerDay: 1, complexShare: 0, emailsPerWeek: 0, meetingsPerWeek: 0, smallTasksPerUserPerDay: 0, searchesPerUserPerDay: 0 };
    const tokens = monthlyTokens(usage, defaultTiers);
    expect(tokens.large).toEqual({ input: 3800, output: 250 });
    expect(tokens.flash).toEqual({ input: 0, output: 0 });
  });

  it('moves the tokens when an action is given another model', () => {
    const usage = { ...PILOT_USAGE, users: 1, workingDays: 1, chatPerUserPerDay: 1, complexShare: 0, emailsPerWeek: 0, meetingsPerWeek: 0, smallTasksPerUserPerDay: 0, searchesPerUserPerDay: 0 };
    const tokens = monthlyTokens(usage, { ...defaultTiers, 'chat-simple': 'flash' });
    expect(tokens.large.input).toBe(0);
    expect(tokens.flash.input).toBe(3800);
  });

  it('prices tokens per million and leaves a model without a price unknown', () => {
    const tokens = { large: { input: 2e6, output: 1e6 }, flash: { input: 1e6, output: 0 }, nano: { input: 0, output: 0 }, embed: { input: 0, output: 0 } };
    const cost = monthlyCost(tokens, { large: { input: 2, output: 6 } });
    expect(cost.perTier.large).toBe(10);
    expect(cost.perTier.flash).toBeNull();
    expect(cost.total).toBe(10);
  });

  it('every action allows the model it proposes', () => {
    for (const a of ACTIONS) expect(a.tiers).toContain(a.tier);
  });
});
