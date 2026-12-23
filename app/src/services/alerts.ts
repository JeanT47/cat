/**
 * Alerts as shown to a user: the alerts the rules find now, the shared follow-up of each one (its case and the
 * questions asked about it), and the alerts that were archived because their cause is gone.
 */
import { getIndex } from '@/db/repository';
import { listAlertAsks, listRequests, loadAlertCases, loadRuleSettings, saveAlertCase, clearAlertCase } from '@/db/store';
import { computeAlerts, visibleTo, type Viewer } from '@/domain/alerts/engine';
import { RULES } from '@/domain/alerts/rules';
import type { Alert } from '@/domain/alerts/types';
import { needsAttention, stageOf, type AlertAsk, type AlertCase, type AlertStage } from '@/domain/alerts/workflow';

export interface AlertItem extends Alert {
  stage: AlertStage;
  /** Shared follow-up: owner, note, who changed it last. Absent while the alert is new. */
  case?: AlertCase;
  /** The latest question asked about this alert on another tool. */
  ask?: AlertAsk;
}

/** Which alerts to list: the ones to deal with, the ones put aside, or the finished ones. */
export type AlertView = 'open' | 'hidden' | 'closed';

const VIEW_STAGES: Record<AlertView, AlertStage[]> = {
  open: ['new', 'seen', 'waiting', 'replied', 'no_reply'],
  hidden: ['snoozed', 'dismissed'],
  closed: ['resolved', 'archived'],
};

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

function ruleAlerts(): Alert[] {
  const ix = getIndex();
  const settings = loadRuleSettings();
  // The catalogue is part of the key, so a change of default thresholds or audiences is never served from an old cache.
  const key = JSON.stringify({ settings, rules: RULES });
  const cache = shared.__catsEyeAlerts;
  if (cache && cache.ix === ix && cache.settings === key) return cache.alerts;
  shared.__catsEyeAlerts = { ix, settings: key, alerts: computeAlerts(ix, settings) };
  return shared.__catsEyeAlerts.alerts;
}

/**
 * Archives the alerts whose cause is gone (the person is staffed, the margin recovered...), and brings back one
 * whose cause came back. Nothing is deleted: the alert stays readable in the "closed" list.
 */
function syncWithCurrent(current: Alert[], cases: Record<string, AlertCase>, today: string): void {
  const active = new Map(current.map((a) => [a.key, a]));
  for (const c of Object.values(cases)) {
    const alert = active.get(c.key);
    if (!alert && c.status !== 'archived') {
      saveAlertCase('system', c.alert, today, { status: 'archived', archiveReason: 'cleared' });
      cases[c.key] = { ...c, status: 'archived', archiveReason: 'cleared', updatedBy: 'system' };
    } else if (alert && c.status === 'archived' && c.archiveReason === 'cleared') {
      clearAlertCase('system', c.key);
      delete cases[c.key];
    }
  }
}

/** The alerts of one viewer in one view, most severe first. */
export function alertsFor(viewer: Viewer, view: AlertView = 'open'): AlertItem[] {
  const ix = getIndex();
  const today = ix.snapshot.today;
  const current = [...ruleAlerts(), ...requestAlerts(today)];
  const cases = loadAlertCases();
  syncWithCurrent(current, cases, today);

  const latestAsk = new Map<string, AlertAsk>();
  for (const ask of listAlertAsks()) latestAsk.set(ask.alertKey, ask);

  // Alerts whose cause is gone are no longer in `current`: they come back from the copy stored in their case.
  const currentKeys = new Set(current.map((a) => a.key));
  const gone = Object.values(cases).filter((c) => !currentKeys.has(c.key)).map((c) => c.alert);

  return visibleTo(viewer, [...current, ...gone])
    .map((a): AlertItem => ({ ...a, case: cases[a.key], ask: latestAsk.get(a.key), stage: stageOf(cases[a.key], latestAsk.get(a.key), today) }))
    .filter((a) => VIEW_STAGES[view].includes(a.stage));
}

/** One alert the viewer is allowed to see, in any stage; throws otherwise. Used before any action on an alert. */
export function alertFor(viewer: Viewer, key: string): AlertItem {
  for (const view of ['open', 'hidden', 'closed'] as const) {
    const found = alertsFor(viewer, view).find((a) => a.key === key);
    if (found) return found;
  }
  throw new Error('This alert does not exist or is not yours to see.');
}

/** Counts alerts per severity that still call for an action (new, answered, or not answered in time). */
export const countByLevel = (alerts: AlertItem[]) => ({
  critical: alerts.filter((a) => a.severity === 'critical' && needsAttention(a.stage)).length,
  warning: alerts.filter((a) => a.severity === 'warning' && needsAttention(a.stage)).length,
  info: alerts.filter((a) => a.severity === 'info' && needsAttention(a.stage)).length,
});
