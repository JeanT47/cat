/** Alerts as shown to a user: domain alerts + that user's own acknowledgements + waiting requests. */
import { getIndex } from '@/db/repository';
import { listRequests, loadAlertStates, loadRuleSettings, type AlertState } from '@/db/store';
import { computeAlerts, visibleTo, type Viewer } from '@/domain/alerts/engine';
import { RULES } from '@/domain/alerts/rules';
import type { Alert } from '@/domain/alerts/types';

export interface AlertItem extends Alert {
  state?: AlertState;
}

/** Every open staffing request is an alert for the staffing manager of the location asked, until it is accepted or refused. */
function requestAlerts(today: string): Alert[] {
  return listRequests()
    .filter((r) => r.status === 'open')
    .map((r): Alert => ({
      key: `request-waiting:${r.id}`, ruleId: 'request-waiting', severity: 'warning', date: r.createdAt.slice(0, 10),
      audience: ['staffing_manager'], locationId: r.locationId,
      title: `Staffing request waiting: ${r.description}`,
      detail: `Requested by ${r.requestedBy}, from ${r.start} to ${r.end} at ${r.allocationPct}%. Today is ${today}.`,
      evidence: [], suggestion: 'Accept or refuse the request.', link: '/requests',
    }));
}

/** Rule evaluation takes a couple of seconds, so it is kept until the data or the thresholds change. */
type AlertCache = { ix: ReturnType<typeof getIndex>; settings: string; alerts: Alert[] };
const shared = globalThis as typeof globalThis & { __catsEyeAlerts?: AlertCache };

function allAlerts(): Alert[] {
  const ix = getIndex();
  const settings = loadRuleSettings();
  // The catalogue is part of the key, so a change of default thresholds or audiences is never served from an old cache.
  const key = JSON.stringify({ settings, rules: RULES });
  const cache = shared.__catsEyeAlerts;
  if (cache && cache.ix === ix && cache.settings === key) return cache.alerts;
  shared.__catsEyeAlerts = { ix, settings: key, alerts: computeAlerts(ix, settings) };
  return shared.__catsEyeAlerts.alerts;
}

/** Open alerts of a user; acknowledged ones stay visible (marked), snoozed and dismissed ones are hidden. */
export function alertsFor(viewer: Viewer, { includeHidden = false } = {}): AlertItem[] {
  const ix = getIndex();
  const states = loadAlertStates(viewer.userId);
  const all = [...allAlerts(), ...requestAlerts(ix.snapshot.today)];
  return visibleTo(viewer, all)
    .map((a) => ({ ...a, state: states[a.key] }))
    .filter((a) => includeHidden || !a.state || a.state.status === 'acknowledged' || (a.state.status === 'snoozed' && (a.state.snoozedUntil ?? '') <= ix.snapshot.today));
}

/** Counts alerts per severity, leaving out the ones the user already acknowledged. */
export const countByLevel =(alerts: AlertItem[]) => ({
  critical: alerts.filter((a) => a.severity === 'critical' && a.state?.status !== 'acknowledged').length,
  warning: alerts.filter((a) => a.severity === 'warning' && a.state?.status !== 'acknowledged').length,
  info: alerts.filter((a) => a.severity === 'info' && a.state?.status !== 'acknowledged').length,
});
