/** What every alert rule receives: the data, today's date and the thresholds of this rule. */
import type { Index } from '../index';
import type { RuleParams } from './types';

export interface RuleContext {
  ix: Index;
  today: string;
  params: RuleParams;
}

/** Count with its word, adding an "s" unless the count is 1 ("1 day", "3 days"). */
export const plural = (n: number, word: string): string => `${n} ${word}${n === 1 ? '' : 's'}`;

/** Short dollar amount for alert text: "$2.5M" from one million up, otherwise "$340k". */
export const usd = (x: number): string => (Math.abs(x) >= 1e6 ? `$${(x / 1e6).toFixed(1)}M` : `$${Math.round(x / 1000)}k`);
