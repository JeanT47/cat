import type { IsoDate, Role } from '../types';

export type Severity = 'info' | 'warning' | 'critical';

export interface EvidenceRow {
  label: string;
  value: string;
}

/** One thing that needs attention, with the proof and a suggested next step. */
export interface Alert {
  /** Stable key: rule + entity (+ period), so the same situation never creates a duplicate. */
  key: string;
  ruleId: string;
  severity: Severity;
  /** Roles allowed to see this alert. */
  audience: Role[];
  /** The deal concerned, when there is one: used to find who to ask about it. */
  dealId?: string;
  /** For account leads: the lead who owns the client concerned. */
  accountLeadId?: string;
  /** For staffing managers: the location concerned. */
  locationId?: string;
  title: string;
  detail: string;
  evidence: EvidenceRow[];
  suggestion?: string;
  /** Page that shows the underlying data. */
  link?: string;
  /** Link used instead of `link` for Leadership, who looks at clients and totals, never at single people. */
  leadershipLink?: string;
  date: IsoDate;
}

export type RuleParams = Record<string, number>;

export interface RuleDefinition {
  id: string;
  title: string;
  description: string;
  audience: Role[];
  params: RuleParams;
  /** What each parameter means, shown on the rules page. */
  paramLabels: Record<string, string>;
}
