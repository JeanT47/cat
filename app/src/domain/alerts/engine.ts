/** Runs every enabled rule and returns the alerts one viewer is allowed to see. */
import type { Index } from '../index';
import type { Role } from '../types';
import {
  benchCostAlerts, concentrationAlerts, contractEndingAlerts, lowMarginAlerts, openRolesImpactAlerts, pipelineCoverageAlerts,
  revenueAtRiskAlerts, revenueForecastAlerts, staffingVsTargetAlerts,
} from './business-rules';
import type { RuleContext } from './context';
import { RULES } from './rules';
import {
  leaveCollisionAlerts, longBenchAlerts, overAllocationAlerts, rolloffAlerts, skillGapAlerts, timezoneAlerts, unfilledRoleAlerts, weakMatchAlerts,
} from './staffing-rules';
import type { Alert, RuleParams, Severity } from './types';

const IMPLEMENTATIONS: Record<string, (ctx: RuleContext) => Alert[]> = {
  rolloff: rolloffAlerts,
  'long-bench': longBenchAlerts,
  'over-allocation': overAllocationAlerts,
  'unfilled-role': unfilledRoleAlerts,
  'weak-match': weakMatchAlerts,
  'skill-gap': skillGapAlerts,
  'tz-overlap': timezoneAlerts,
  'leave-collision': leaveCollisionAlerts,
  'contract-ending': contractEndingAlerts,
  'staffing-vs-target': staffingVsTargetAlerts,
  'revenue-at-risk': revenueAtRiskAlerts,
  'pipeline-coverage': pipelineCoverageAlerts,
  'low-margin': lowMarginAlerts,
  'client-concentration': concentrationAlerts,
  'open-roles-impact': openRolesImpactAlerts,
  'bench-cost': benchCostAlerts,
  'revenue-forecast': revenueForecastAlerts,
};

export interface RuleSetting {
  enabled: boolean;
  params: RuleParams;
}

export interface Viewer {
  userId: string;
  role: Role;
  /** Staffing manager: the location they allocate. */
  locationId?: string;
}

const SEVERITY_ORDER: Record<Severity, number> = { critical: 0, warning: 1, info: 2 };

/** All alerts of all rules, before any rights filtering. */
export function computeAlerts(ix: Index, settings: Record<string, RuleSetting> = {}): Alert[] {
  const alerts: Alert[] = [];
  for (const rule of RULES) {
    const setting = settings[rule.id];
    if (setting && !setting.enabled) continue;
    const found = IMPLEMENTATIONS[rule.id]({ ix, today: ix.snapshot.today, params: { ...rule.params, ...setting?.params } });
    // The audience of a rule is defined once, in the catalogue.
    alerts.push(...found.map((a) => ({ ...a, audience: rule.audience })));
  }
  return alerts;
}

/**
 * Rights: an account lead sees alerts on his own clients; a staffing manager sees his location
 * (alerts without a location are company-wide and shown to him too); leadership sees everything.
 */
export function visibleTo(viewer: Viewer, alerts: Alert[]): Alert[] {
  return alerts
    .filter((a) => a.audience.includes(viewer.role))
    .filter((a) => {
      if (viewer.role === 'account_lead') return a.accountLeadId === viewer.userId;
      if (viewer.role === 'staffing_manager') return !a.locationId || a.locationId === viewer.locationId;
      return true;
    })
    // Leadership looks at clients and totals: use the leadership link when a rule has one.
    .map((a) => (viewer.role === 'leadership' && a.leadershipLink ? { ...a, link: a.leadershipLink } : a))
    .sort((x, y) => SEVERITY_ORDER[x.severity] - SEVERITY_ORDER[y.severity] || x.date.localeCompare(y.date));
}
