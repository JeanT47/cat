/** Small formatting helpers shared by pages. */

/** Formats a ratio as a percentage: 0.756 -> "76%". */
export const pct =(x: number, digits = 0): string => `${(x * 100).toFixed(digits)}%`;

/** Formats dollars: full amount below 10,000, "$12k" up to a million, "$1.2M" above. */
export const usd =(x: number): string => {
  const sign = x < 0 ? '-' : '';
  const a = Math.abs(x);
  if (a >= 1e6) return `${sign}$${(a / 1e6).toFixed(1)}M`;
  if (a >= 1e4) return `${sign}$${Math.round(a / 1e3)}k`;
  return `${sign}$${Math.round(a).toLocaleString('en-US')}`;
};

/** Rounds to a whole number with thousands separators. */
export const num =(x: number): string => Math.round(x).toLocaleString('en-US');

/** Builds "path?a=1&b=2", leaving out empty values. */
export function href(path: string, params: Record<string, string | undefined | null>): string {
  const query = Object.entries(params)
    .filter(([, v]) => v !== undefined && v !== null && v !== '')
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`)
    .join('&');
  return query ? `${path}?${query}` : path;
}

/** Search-params of a Next page, flattened to single strings. */
export function flatten(params: Record<string, string | string[] | undefined>): Record<string, string | undefined> {
  return Object.fromEntries(Object.entries(params).map(([k, v]) => [k, Array.isArray(v) ? v[0] : v]));
}
