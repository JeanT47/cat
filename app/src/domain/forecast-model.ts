/**
 * Forecasting models for the weekly demand series (docs/10, section 3).
 *
 * A model takes the history of one series and returns a median plus a low and a high band for the next weeks.
 * Two models share the same interface: the plain `baselineModel` below (always available, no dependency) and
 * Timestral (services/timestral.ts, off until ACV approves its licence). `backtest` replays the past to tell
 * whether a model beats just repeating the last value: that is the proof a model is worth using.
 */

export interface SeriesForecast {
  /** Median forecast, one value per week ahead. */
  median: number[];
  /** Low band (about the 10th percentile). */
  lower: number[];
  /** High band (about the 90th percentile). */
  upper: number[];
}

export interface ForecastModel {
  name: string;
  forecast(history: number[], horizon: number): Promise<SeriesForecast>;
}

const WEEKS_PER_YEAR = 52;
/** Number of recent weeks the trend is fitted on. */
const TREND_WINDOW = 52;
/** The trend loses 10% of its strength every week, so a slope seen in the past is not extended for a year. */
const TREND_DAMPING = 0.9;
/** Share of the seasonal pattern that is used (removed before the trend is fitted, added back after): with two or three years of history it is a noisy signal. */
const SEASON_WEIGHT = 0.75;
/** Normal quantile for the 10th and 90th percentiles. */
const Z_80 = 1.2816;
/** Weeks of history used to measure how far the series moves over h weeks. */
const SPREAD_WINDOW = 104;
/** Fewest pairs of weeks needed to trust a measured spread. */
const MIN_PAIRS = 8;

const mean = (xs: number[]): number => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : 0);
const stdDev = (xs: number[]): number => Math.sqrt(mean(xs.map((x) => (x - mean(xs)) ** 2)));

/** Slope per week of the least-squares line through the points. */
function slopeOf(ys: number[]): number {
  const n = ys.length;
  if (n < 2) return 0;
  const mx = (n - 1) / 2;
  const my = mean(ys);
  let sxy = 0;
  let sxx = 0;
  ys.forEach((y, x) => { sxy += (x - mx) * (y - my); sxx += (x - mx) ** 2; });
  return sxx === 0 ? 0 : sxy / sxx;
}

/**
 * How far the series usually moves over h weeks, for h = 1..horizon: the spread of (value h weeks later - value now).
 * Beyond the distance that the history can measure, the last measured spread grows with the square root of the distance.
 */
function movementSpread(series: number[], horizon: number): number[] {
  const recent = series.slice(-SPREAD_WINDOW);
  const spread: number[] = [];
  let lastMeasured = { h: 0, value: 0 };
  for (let h = 1; h <= horizon; h++) {
    const moves = recent.slice(h).map((v, i) => v - recent[i]);
    if (moves.length >= MIN_PAIRS) lastMeasured = { h, value: stdDev(moves) };
    const value = lastMeasured.h === 0 ? 0 : lastMeasured.value * Math.sqrt(h / lastMeasured.h);
    spread.push(Math.max(value, spread[h - 2] ?? 0)); // never narrower than at a shorter distance
  }
  return spread;
}

/**
 * Seasonal pattern by week of the year, from the gap between each week and a 53-week moving average.
 * Needs at least two years of history (104 weeks), otherwise there is no pattern to learn and null is returned.
 */
export function seasonalProfile(history: number[]): number[] | null {
  const n = history.length;
  const half = WEEKS_PER_YEAR / 2;
  if (n < 2 * WEEKS_PER_YEAR) return null;
  const sums = new Array<number>(WEEKS_PER_YEAR).fill(0);
  const counts = new Array<number>(WEEKS_PER_YEAR).fill(0);
  for (let t = half; t < n - half; t++) {
    const movingAverage = mean(history.slice(t - half, t + half + 1));
    sums[t % WEEKS_PER_YEAR] += history[t] - movingAverage;
    counts[t % WEEKS_PER_YEAR] += 1;
  }
  if (counts.some((c) => c === 0)) return null;
  return sums.map((s, i) => s / counts[i]);
}

/**
 * The reference model: the last value, plus a damped trend fitted on the last year, plus the yearly pattern when
 * two years of history exist. The bands come from how far the series really moved over the same distance in the past.
 */
export const baselineModel: ForecastModel = {
  name: 'Baseline (last value + damped trend + seasonality)',
  async forecast(history, horizon) {
    const season = seasonalProfile(history);
    const seasonAt = (t: number): number => (season ? SEASON_WEIGHT * season[t % WEEKS_PER_YEAR] : 0);
    // The trend is fitted on the series without its seasonal pattern, so a seasonal bump is not mistaken for a trend.
    const adjusted = history.map((y, t) => y - seasonAt(t));
    const slope = slopeOf(adjusted.slice(-TREND_WINDOW));
    const level = adjusted[adjusted.length - 1] ?? 0;
    const spread = movementSpread(adjusted, horizon);
    const floor = Math.max(0.05 * mean(adjusted.slice(-TREND_WINDOW)), 0.01);
    const median: number[] = [];
    const lower: number[] = [];
    const upper: number[] = [];
    let trend = 0;
    for (let h = 1; h <= horizon; h++) {
      trend += slope * TREND_DAMPING ** h;
      const m = Math.max(0, level + trend + seasonAt(history.length + h - 1));
      const band = Z_80 * Math.max(spread[h - 1], floor);
      median.push(m);
      lower.push(Math.max(0, m - band));
      upper.push(m + band);
    }
    return { median, lower, upper };
  },
};

/** The naive reference every model must beat: the last known value, held flat. */
export const lastValueModel: ForecastModel = {
  name: 'Last value',
  async forecast(history, horizon) {
    const last = history[history.length - 1] ?? 0;
    const flat = new Array<number>(horizon).fill(last);
    return { median: flat, lower: flat, upper: flat };
  },
};

export interface BacktestResult {
  /** Number of past dates the model was tested from. */
  origins: number;
  /** Weeks ahead that were predicted each time. */
  horizon: number;
  /** Weighted absolute percentage error of the model (0 = perfect). */
  error: number;
  /** Same error for "repeat the last value". */
  naiveError: number;
  /** Share of real weeks that fell between the low and the high band (about 80% is expected). */
  coverage: number;
}

export interface BacktestOptions {
  horizon?: number;
  /** Weeks of history the model gets at the earliest test date. */
  minHistory?: number;
  /** Weeks between two test dates. */
  step?: number;
}

/**
 * Replays the past: from several dates, the model sees only what came before and predicts the next weeks,
 * which are then compared with what really happened. Returns null when the series is too short to test.
 */
export async function backtest(series: number[], model: ForecastModel, options: BacktestOptions = {}): Promise<BacktestResult | null> {
  const { horizon = 13, minHistory = 26, step = 4 } = options;
  let origins = 0;
  let absError = 0;
  let naiveAbsError = 0;
  let actualTotal = 0;
  let inside = 0;
  let points = 0;
  for (let t = minHistory; t + horizon <= series.length; t += step) {
    const history = series.slice(0, t);
    const actual = series.slice(t, t + horizon);
    const predicted = await model.forecast(history, horizon);
    const naive = await lastValueModel.forecast(history, horizon);
    actual.forEach((a, i) => {
      absError += Math.abs(a - predicted.median[i]);
      naiveAbsError += Math.abs(a - naive.median[i]);
      actualTotal += Math.abs(a);
      if (a >= predicted.lower[i] && a <= predicted.upper[i]) inside += 1;
      points += 1;
    });
    origins += 1;
  }
  if (origins === 0 || actualTotal === 0) return null;
  return { origins, horizon, error: absError / actualTotal, naiveError: naiveAbsError / actualTotal, coverage: inside / points };
}
