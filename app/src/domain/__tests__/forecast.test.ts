import { afterEach, describe, expect, it, vi } from 'vitest';
import { weeklyDemand, weeklyPipelineDemand, currentCapacityFte, TOTAL } from '../demand-history';
import { backtest, baselineModel, lastValueModel, seasonalProfile, type ForecastModel } from '../forecast-model';
import { buildDemandForecast, reliabilityOf, targetUtilisation } from '@/services/demand-forecast';
import { timestralConfigured, timestralModel } from '@/services/timestral';
import { deal, makeIndex, person, role } from './fixture';

const WEEKS = ['2027-01-04', '2027-01-11', '2027-01-18'];

describe('weeklyDemand', () => {
  it('counts FTE per week: one full-time role for a full week is 1', () => {
    const ix = makeIndex();
    expect(weeklyDemand(ix, WEEKS, 'total').get(TOTAL)).toEqual([1, 0, 0]);
  });

  it('counts a partial week by its working days and ignores deals that are not won', () => {
    const ix = makeIndex({
      deals: [deal({ start: '2027-01-06', end: '2027-01-14' }), deal({ id: 'd2', status: 'proposal', start: '2027-01-04', end: '2027-01-08' })],
      roles: [role(), role({ id: 'r2', dealId: 'd2' })],
    });
    // d1: Wed-Fri of week 1 (3 days), Mon-Thu of week 2 (4 days). d2 is only a proposal.
    expect(weeklyDemand(ix, WEEKS, 'total').get(TOTAL)).toEqual([3 / 5, 4 / 5, 0]);
  });

  it('splits by skill domain and by location according to the deal split', () => {
    const ix = makeIndex({ deals: [deal({ split: [{ locationId: 'paris', pct: 60 }, { locationId: 'singapore', pct: 40 }] })] });
    expect(weeklyDemand(ix, WEEKS, 'skillDomain').get('Back end')).toEqual([1, 0, 0]);
    const byLocation = weeklyDemand(ix, WEEKS, 'location');
    expect(byLocation.get('paris')?.[0]).toBeCloseTo(0.6);
    expect(byLocation.get('singapore')?.[0]).toBeCloseTo(0.4);
  });

  it('weights pipeline deals by their chance of signing', () => {
    const ix = makeIndex({ deals: [deal({ status: 'proposal', probability: 0.5 })] });
    expect(weeklyPipelineDemand(ix, WEEKS, 'total').get(TOTAL)).toEqual([0.5, 0, 0]);
  });

  it('adds up the capacity of people in FTE', () => {
    const people = [person(), person({ id: 'p2', contractPct: 60 }), person({ id: 'p3', locationId: 'singapore' })];
    const capacity = currentCapacityFte(people, (p) => p.locationId);
    expect(capacity.get('paris')).toBeCloseTo(1.6);
    expect(capacity.get('singapore')).toBe(1);
  });
});

const seasonal = (weeks: number): number[] => Array.from({ length: weeks }, (_, t) => 10 + 3 * Math.sin((2 * Math.PI * t) / 52));

describe('baselineModel', () => {
  it('keeps a steady series near its level and widens the band with the distance', async () => {
    const wobble = Array.from({ length: 80 }, (_, t) => 8 + 0.8 * Math.sin(t / 5) + 0.4 * Math.sin(t / 2));
    const f = await baselineModel.forecast(wobble, 26);
    expect(Math.abs(f.median[0] - 8)).toBeLessThan(1.5);
    expect(Math.abs(f.median[25] - 8)).toBeLessThan(1.5);
    expect(f.upper[25] - f.lower[25]).toBeGreaterThan(f.upper[0] - f.lower[0]);
    expect(f.lower.every((x) => x >= 0)).toBe(true);
  });

  it('damps a rising trend instead of extending it for a year', async () => {
    const rising = Array.from({ length: 40 }, (_, t) => 5 + t * 0.2);
    const f = await baselineModel.forecast(rising, 52);
    const straight = rising[39] + 0.2 * 52;
    expect(f.median[51]).toBeGreaterThan(rising[39]);
    expect(f.median[51]).toBeLessThan(straight);
  });

  it('learns a yearly pattern only with two years of history', async () => {
    expect(seasonalProfile(seasonal(80))).toBeNull();
    expect(seasonalProfile(seasonal(156))).not.toBeNull();
  });

  it('never goes below zero', async () => {
    const f = await baselineModel.forecast([3, 2, 1, 0.5, 0.2, 0, 0, 0, 0, 0], 20);
    expect(f.median.every((x) => x >= 0)).toBe(true);
  });
});

describe('backtest', () => {
  it('returns null when the history is too short to replay', async () => {
    expect(await backtest(new Array<number>(20).fill(5), baselineModel)).toBeNull();
  });

  it('beats "repeat the last value" on a series with a yearly pattern', async () => {
    const result = await backtest(seasonal(156), baselineModel, { minHistory: 104 });
    expect(result).not.toBeNull();
    expect(result!.error).toBeLessThan(result!.naiveError);
  });

  it('reports the same error for the naive model and for itself', async () => {
    const result = await backtest(seasonal(100), lastValueModel);
    expect(result!.error).toBeCloseTo(result!.naiveError);
  });
});

describe('hiring needs', () => {
  const flatModel = (value: number): ForecastModel => ({
    name: 'Flat test model',
    async forecast(_history, horizon) {
      const flat = new Array<number>(horizon).fill(value);
      return { median: flat, lower: flat, upper: flat.map((x) => x * 1.5) };
    },
  });

  it('compares the forecast demand with the capacity of today, at the target utilisation', async () => {
    const people = [person(), person({ id: 'p2', name: 'Other Person' })];
    const ix = makeIndex({ people, targets: [{ id: 't', scope: 'global', metric: 'staffing_rate', quarterStart: '2027-01-01', value: 0.8 }] });
    expect(targetUtilisation(ix)).toBeCloseTo(0.8);
    const result = await buildDemandForecast(ix, flatModel(4));
    const paris = result.byLocation.find((r) => r.key === 'paris');
    // 4 FTE of demand at 80% utilisation need 5 FTE; 2 are there, so 3 hires. High case: 6 / 0.8 = 7.5 -> 5.5 -> 6.
    expect(paris?.capacity).toBe(2);
    expect(paris?.quarters[0].hires).toBe(3);
    expect(result.overall.capacity).toBe(2);
    expect(paris?.peakHiresHigh).toBe(6);
  });

  it('never forecasts less than what is already signed', async () => {
    const ix = makeIndex({ deals: [deal({ start: '2027-01-11', end: '2027-04-30' })], roles: [role({ fte: 6 })] });
    const result = await buildDemandForecast(ix, flatModel(1));
    expect(result.byLocation.find((r) => r.key === 'paris')?.quarters[0].demand).toBeGreaterThan(5);
  });

  it('names no person and no deal, and defaults the utilisation to 85%', async () => {
    const ix = makeIndex();
    expect(targetUtilisation(ix)).toBe(0.85);
    const text = JSON.stringify(await buildDemandForecast(ix, baselineModel));
    expect(text).not.toContain('Test Person');
    expect(text).not.toContain('Test deal');
  });
});

describe('reliabilityOf', () => {
  const better = { origins: 10, horizon: 13, error: 0.1, naiveError: 0.2, coverage: 0.8 };
  it('grows with the length of the history', () => {
    expect(reliabilityOf(30, better)).toBe('low');
    expect(reliabilityOf(80, better)).toBe('medium');
    expect(reliabilityOf(130, better)).toBe('good');
  });
  it('is never "good" when the model does not beat repeating the last value, or was not tested', () => {
    expect(reliabilityOf(130, { ...better, error: 0.3 })).toBe('medium');
    expect(reliabilityOf(130, null)).toBe('medium');
  });
});

describe('Timestral adapter', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it('is off unless TIMESTRAL_URL is set, and refuses to be created without it', () => {
    vi.stubEnv('TIMESTRAL_URL', '');
    expect(timestralConfigured()).toBe(false);
    expect(() => timestralModel()).toThrow(/not configured/);
  });

  it('calls the configured service and reads the quantiles', async () => {
    vi.stubEnv('TIMESTRAL_URL', 'http://forecast.test/');
    const fetchMock = vi.fn(async (_url: string) => new Response(JSON.stringify({ quantiles: { '0.1': [1, -1], '0.5': [2, 2], '0.9': [3, 3] } })));
    vi.stubGlobal('fetch', fetchMock);
    const f = await timestralModel().forecast([1, 2, 3], 2);
    expect(f).toEqual({ median: [2, 2], lower: [1, 0], upper: [3, 3] });
    expect(fetchMock.mock.calls[0][0]).toBe('http://forecast.test/forecast');
  });

  it('rejects an answer that does not have the expected shape', async () => {
    vi.stubEnv('TIMESTRAL_URL', 'http://forecast.test');
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ nope: true }))));
    await expect(timestralModel().forecast([1], 1)).rejects.toThrow();
  });
});
