/**
 * 12-month demand forecast and hiring needs, for Leadership (docs/10, section 3).
 *
 * Signed deals are exact: the engine counts them. The model only predicts what is not there yet, so each future week is split into
 *   signed (exact) + weighted pipeline (exact weights, uncertain outcome) + "not in the pipe yet" (what the model expects on top).
 * Hiring needs compare the forecast demand with today's capacity. Everything is aggregated by skill domain and location: no person appears.
 */
import { addDays, weekStart } from '@/domain/dates';
import {
  TOTAL, currentCapacityFte, weeklyDemand, weeklyPipelineDemand, type DemandSplit,
} from '@/domain/demand-history';
import { backtest, type BacktestResult, type ForecastModel, type SeriesForecast } from '@/domain/forecast-model';
import type { Index } from '@/domain/index';
import type { IsoDate, Person } from '@/domain/types';
import { personGroup } from '@/services/dimensions';
import { activeForecastModel } from '@/services/timestral';

export const HORIZON_WEEKS = 52;
const QUARTER_WEEKS = 13;
const DEFAULT_UTILISATION = 0.85;

export interface ForecastPoint {
  week: IsoDate;
  /** Demand that really happened (past weeks). */
  actual?: number;
  /** Future weeks: demand of signed deals. */
  signed?: number;
  /** Future weeks: weighted pipeline demand. */
  pipeline?: number;
  /** Future weeks: model forecast of the total demand, with its low and high band. */
  median?: number;
  lower?: number;
  upper?: number;
}

export interface QuarterNeed {
  label: string;
  /** FTE the model expects clients to ask for (median, and the high band). */
  demand: number;
  demandHigh: number;
  /** People to have in place on top of today's capacity: median case and high case. */
  hires: number;
  hiresHigh: number;
}

export interface HiringRow {
  key: string;
  label: string;
  /** FTE of people today. */
  capacity: number;
  quarters: QuarterNeed[];
  /** Largest number of hires needed over the year, median and high case. */
  peakHires: number;
  peakHiresHigh: number;
}

export interface DemandForecast {
  modelName: string;
  today: IsoDate;
  historyWeeks: number;
  /** How far the history allows trusting the forecast. */
  reliability: 'low' | 'medium' | 'good';
  utilisation: number;
  points: ForecastPoint[];
  /** Hiring need of the whole company: the figure to read first, since the splits below are not additive. */
  overall: HiringRow;
  bySkillDomain: HiringRow[];
  byLocation: HiringRow[];
  /** Replay of the past on the total series; null when the history is too short. */
  backtest: BacktestResult | null;
}

/** Share of available time a person is expected to spend on client work: the staffing-rate target, or 85%. */
export function targetUtilisation(ix: Index): number {
  const targets = ix.snapshot.targets.filter((t) => t.metric === 'staffing_rate' && t.quarterStart <= ix.snapshot.today);
  if (targets.length === 0) return DEFAULT_UTILISATION;
  const latest = targets.reduce((m, t) => (t.quarterStart > m ? t.quarterStart : m), '');
  const current = targets.filter((t) => t.quarterStart === latest);
  return current.reduce((s, t) => s + t.value, 0) / current.length;
}

/** Complete weeks before today, from the first week with any demand. */
function historyWeeksOf(ix: Index): IsoDate[] {
  const thisWeek = weekStart(ix.snapshot.today);
  const firstDeal = ix.snapshot.deals.reduce((m, d) => (d.start < m ? d.start : m), thisWeek);
  const weeks: IsoDate[] = [];
  for (let w = weekStart(firstDeal); w < thisWeek; w = addDays(w, 7)) weeks.push(w);
  return weeks;
}

const futureWeeksOf = (ix: Index): IsoDate[] =>
  Array.from({ length: HORIZON_WEEKS }, (_, i) => addDays(weekStart(ix.snapshot.today), 7 * i));

/** From the length of the history; capped at "medium" when the replay of the past shows the model does not beat "repeat the last value". */
export function reliabilityOf(weeks: number, test: BacktestResult | null): DemandForecast['reliability'] {
  const byHistory = weeks < 52 ? 'low' : weeks < 104 ? 'medium' : 'good';
  const beatsNaive = test !== null && test.error < test.naiveError;
  return byHistory === 'good' && !beatsNaive ? 'medium' : byHistory;
}

const mean = (xs: number[]): number => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : 0);

/** Needs by quarter for one series, from the forecast and the demand already known. */
function quarterNeeds(
  forecast: SeriesForecast, known: number[], capacity: number, utilisation: number, quarterLabels: string[],
): { quarters: QuarterNeed[]; peakHires: number; peakHiresHigh: number } {
  const quarters = quarterLabels.map((label, q) => {
    const weeks = Array.from({ length: QUARTER_WEEKS }, (_, i) => q * QUARTER_WEEKS + i);
    // The forecast can never be lower than what is already signed or weighted in the pipe.
    const demand = mean(weeks.map((w) => Math.max(forecast.median[w], known[w])));
    const demandHigh = mean(weeks.map((w) => Math.max(forecast.upper[w], known[w])));
    const hires = Math.round(Math.max(0, demand / utilisation - capacity));
    const hiresHigh = Math.round(Math.max(0, demandHigh / utilisation - capacity));
    return { label, demand, demandHigh, hires, hiresHigh };
  });
  return { quarters, peakHires: Math.max(...quarters.map((q) => q.hires)), peakHiresHigh: Math.max(...quarters.map((q) => q.hiresHigh)) };
}

/** Series a person's capacity belongs to: everything, their location, or the domain of their strongest skill. */
function groupOfPerson(ix: Index, split: DemandSplit, p: Person): string {
  if (split === 'location') return p.locationId;
  return split === 'skillDomain' ? personGroup(ix, 'skillDomain', p) : TOTAL;
}

async function hiringRows(
  ix: Index, model: ForecastModel, split: DemandSplit,
  history: IsoDate[], future: IsoDate[], utilisation: number, quarterLabels: string[],
): Promise<HiringRow[]> {
  const past = weeklyDemand(ix, history, split);
  const signed = weeklyDemand(ix, future, split);
  const pipeline = weeklyPipelineDemand(ix, future, split);
  const capacity = currentCapacityFte(ix.snapshot.people, (p) => groupOfPerson(ix, split, p));
  const keys = [...new Set([...past.keys(), ...signed.keys(), ...capacity.keys()])];
  const zeros = (n: number): number[] => new Array<number>(n).fill(0);

  const rows = await Promise.all(keys.map(async (key) => {
    const forecast = await model.forecast(past.get(key) ?? zeros(history.length), HORIZON_WEEKS);
    const known = future.map((_, i) => (signed.get(key)?.[i] ?? 0) + (pipeline.get(key)?.[i] ?? 0));
    const cap = capacity.get(key) ?? 0;
    return { key, label: split === 'location' ? ix.location.get(key)?.name ?? key : key === TOTAL ? 'All people' : key, capacity: cap, ...quarterNeeds(forecast, known, cap, utilisation, quarterLabels) };
  }));
  return rows.sort((a, b) => b.peakHires - a.peakHires || b.capacity - a.capacity);
}

/** Builds the whole forecast screen for a model (not cached: see `getDemandForecast`). */
export async function buildDemandForecast(ix: Index, model: ForecastModel): Promise<DemandForecast> {
  const history = historyWeeksOf(ix);
  const future = futureWeeksOf(ix);
  const utilisation = targetUtilisation(ix);
  const quarterLabels = ['Next 3 months', 'Months 4-6', 'Months 7-9', 'Months 10-12'];

  const actual = weeklyDemand(ix, history, 'total').get(TOTAL) ?? new Array<number>(history.length).fill(0);
  const signed = weeklyDemand(ix, future, 'total').get(TOTAL) ?? new Array<number>(future.length).fill(0);
  const pipeline = weeklyPipelineDemand(ix, future, 'total').get(TOTAL) ?? new Array<number>(future.length).fill(0);
  const forecast = await model.forecast(actual, HORIZON_WEEKS);

  // Chart: the last year of history, then the year ahead.
  const recent = Math.max(0, history.length - HORIZON_WEEKS);
  const points: ForecastPoint[] = [
    ...history.slice(recent).map((week, i): ForecastPoint => ({ week, actual: actual[recent + i] })),
    ...future.map((week, i): ForecastPoint => ({
      week, signed: signed[i], pipeline: pipeline[i], median: forecast.median[i], lower: forecast.lower[i], upper: forecast.upper[i],
    })),
  ];

  const test = await backtest(actual, model);
  return {
    modelName: model.name,
    reliability: reliabilityOf(history.length, test),
    today: ix.snapshot.today,
    historyWeeks: history.length,
    utilisation,
    points,
    overall: (await hiringRows(ix, model, 'total', history, future, utilisation, quarterLabels))[0],
    bySkillDomain: await hiringRows(ix, model, 'skillDomain', history, future, utilisation, quarterLabels),
    byLocation: await hiringRows(ix, model, 'location', history, future, utilisation, quarterLabels),
    backtest: test,
  };
}

// Computing it takes a moment with a remote model, so the result is kept until the data changes (a new snapshot is a new `ix`).
const cache = new WeakMap<Index, Map<string, Promise<DemandForecast>>>();

/** The forecast for the model currently configured, cached per snapshot. */
export function getDemandForecast(ix: Index): Promise<DemandForecast> {
  const model = activeForecastModel();
  const perModel = cache.get(ix) ?? new Map<string, Promise<DemandForecast>>();
  cache.set(ix, perModel);
  let result = perModel.get(model.name);
  if (!result) {
    result = buildDemandForecast(ix, model);
    result.catch(() => perModel.delete(model.name)); // do not keep a failure
    perModel.set(model.name, result);
  }
  return result;
}
