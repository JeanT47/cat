/**
 * Timestral adapter (Mistral's time-series model), written but OFF by default.
 *
 * It is switched on only by setting TIMESTRAL_URL, and it must not be set before ACV approves the model's licence
 * (opensource@acvauctions.com, see docs/10 section 3). Nothing is downloaded or run by this file.
 *
 * The model itself would run in a small separate service on CPU (not written yet). This adapter only fixes the
 * contract between the app and that service, which is our own design and not Mistral's API:
 *   POST {TIMESTRAL_URL}/forecast   { series: number[], horizon: number, quantiles: [0.1, 0.5, 0.9] }
 *   200 -> { quantiles: { "0.1": number[], "0.5": number[], "0.9": number[] } }   (one value per week ahead)
 */
import { z } from 'zod';
import { baselineModel, type ForecastModel, type SeriesForecast } from '@/domain/forecast-model';

const TIMEOUT_MS = 30_000;

const Response = z.object({
  quantiles: z.object({ '0.1': z.array(z.number()), '0.5': z.array(z.number()), '0.9': z.array(z.number()) }),
});

/** True when the Timestral service is configured. */
export const timestralConfigured = (): boolean => Boolean(process.env.TIMESTRAL_URL);

/** Creates the model that asks the Timestral service. Throws if TIMESTRAL_URL is missing. */
export function timestralModel(): ForecastModel {
  const url = process.env.TIMESTRAL_URL;
  if (!url) throw new Error('Timestral is not configured: TIMESTRAL_URL is not set.');
  return {
    name: 'Timestral',
    async forecast(history, horizon): Promise<SeriesForecast> {
      const res = await fetch(`${url.replace(/\/$/, '')}/forecast`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ series: history, horizon, quantiles: [0.1, 0.5, 0.9] }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (!res.ok) throw new Error(`Timestral service answered ${res.status}.`);
      const { quantiles } = Response.parse(await res.json());
      const clean = (xs: number[]): number[] => xs.slice(0, horizon).map((x) => Math.max(0, x));
      return { median: clean(quantiles['0.5']), lower: clean(quantiles['0.1']), upper: clean(quantiles['0.9']) };
    },
  };
}

/** The model the forecast screen uses: Timestral when configured, the baseline otherwise. */
export const activeForecastModel = (): ForecastModel => (timestralConfigured() ? timestralModel() : baselineModel);
