/** Period selection from the URL: the default is the current quarter, any range can be chosen. */
import { addDays, addMonths, monthStart, quarterLabel, quarterOf } from '@/domain/dates';
import type { IsoDate, Period } from '@/domain/types';

export interface PeriodChoice extends Period {
  label: string;
  /** Query-string fragment that selects this period. */
  query: string;
}

const ISO = /^\d{4}-\d{2}-\d{2}$/;

/** The quick period choices offered in the selector (this, next and last quarter, this month, year, 12-month windows). */
export function periodPresets(today: IsoDate): PeriodChoice[] {
  const q = quarterOf(today);
  const next = quarterOf(addDays(q.end, 1));
  const prev = quarterOf(addDays(q.start, -1));
  const year = today.slice(0, 4);
  const month = { start: monthStart(today), end: addDays(addMonths(monthStart(today), 1), -1) };
  const make = (label: string, p: Period): PeriodChoice => ({ ...p, label, query: `from=${p.start}&to=${p.end}` });
  return [
    make(`This quarter (${quarterLabel(today)})`, q),
    make(`Next quarter (${quarterLabel(next.start)})`, next),
    make(`Last quarter (${quarterLabel(prev.start)})`, prev),
    make('This month', month),
    make(`Year ${year}`, { start: `${year}-01-01`, end: `${year}-12-31` }),
    make('Last 12 months', { start: addDays(today, -365), end: today }),
    make('Next 12 months', { start: today, end: addDays(today, 365) }),
  ];
}

/** Reads `from` and `to` (YYYY-MM-DD) from the URL; a missing, malformed or reversed range gives the current quarter. */
export function parsePeriod(params: Record<string, string | undefined>, today: IsoDate): Period {
  const { from, to } = params;
  if (from && to && ISO.test(from) && ISO.test(to) && from <= to) return { start: from, end: to };
  return quarterOf(today);
}
