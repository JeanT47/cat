/**
 * "What matters today": the first thing a person sees on the home page, before asking anything.
 * Built from the same alerts, requests and proposals as the rest of the app, so it needs no language model.
 * Each item points to the page where the person can act on it.
 */
import { getIndex } from '@/db/repository';
import { listRequests, listSlack } from '@/db/store';
import type { Viewer } from '@/domain/alerts/engine';
import type { Severity } from '@/domain/alerts/types';
import { RULES } from '@/domain/alerts/rules';
import { needsAttention } from '@/domain/alerts/workflow';
import { alertsFor } from './alerts';
import { changesFor } from './ingest';

export interface BriefingItem {
  id: string;
  severity: Severity;
  title: string;
  detail: string;
  /** Page to open. */
  href: string;
  /** Question to send to the assistant about this item. */
  ask: string;
}

const MAX_ITEMS = 7;
const SEVERITY_RANK: Record<Severity, number> = { critical: 0, warning: 1, info: 2 };

/** One item per rule that has open alerts (the worst severity wins); a single alert links straight to its own page. */
function alertItems(viewer: Viewer): BriefingItem[] {
  const open = alertsFor(viewer).filter((a) => needsAttention(a.stage));
  const items: BriefingItem[] = [];
  for (const rule of RULES) {
    const alerts = open.filter((a) => a.ruleId === rule.id);
    if (alerts.length === 0) continue;
    const worst = alerts.reduce((w, a) => (SEVERITY_RANK[a.severity] < SEVERITY_RANK[w] ? a.severity : w), 'info' as Severity);
    const critical = alerts.filter((a) => a.severity === 'critical').length;
    items.push(alerts.length === 1
      ? { id: alerts[0].key, severity: worst, title: alerts[0].title, detail: alerts[0].detail, href: alerts[0].link ?? '/alerts', ask: `Help me with this: ${alerts[0].title}` }
      : {
        id: rule.id, severity: worst, title: `${alerts.length} alerts: ${rule.title.toLowerCase()}`,
        detail: critical ? `${critical} critical. ${alerts[0].title}` : alerts[0].title,
        href: `/alerts?rule=${rule.id}`, ask: `Summarise the "${rule.title}" alerts and tell me what to do first.`,
      });
  }
  return items;
}

/** Requests, proposals and announcements waiting for this person. */
function waitingItems(viewer: Viewer): BriefingItem[] {
  const items: BriefingItem[] = [];
  const toDecide = listRequests().filter((r) => r.status === 'open' && (viewer.role === 'leadership' || (viewer.role === 'staffing_manager' && r.locationId === viewer.locationId)));
  if (toDecide.length) {
    items.push({ id: 'requests', severity: 'warning', title: `${toDecide.length} staffing ${toDecide.length === 1 ? 'request' : 'requests'} waiting for your decision`, detail: toDecide[0].description, href: '/requests', ask: 'Which staffing requests are waiting for me, and what would you answer?' });
  }
  const proposals = changesFor(viewer);
  if (proposals.length) {
    items.push({ id: 'inbox', severity: 'warning', title: `${proposals.length} proposed ${proposals.length === 1 ? 'change' : 'changes'} to confirm in the Inbox`, detail: 'Found in emails, meetings or by the assistant. Nothing is applied until you accept.', href: '/ingest', ask: 'What is waiting in my Inbox?' });
  }
  const drafts = viewer.role === 'account_lead' ? [] : listSlack().filter((m) => m.status === 'draft');
  if (drafts.length) {
    items.push({ id: 'slack', severity: 'info', title: `${drafts.length} Slack ${drafts.length === 1 ? 'message' : 'messages'} ready to post`, detail: drafts[0].text.split('\n')[0], href: '/slack', ask: 'Which Slack messages are ready to post?' });
  }
  const mine = listRequests().filter((r) => r.requestedBy === viewer.userId && r.status !== 'open' && (r.decisionNote !== undefined || r.decidedBy));
  if (mine.length) {
    const last = mine[0];
    items.push({ id: 'my-requests', severity: 'info', title: `Your request "${last.description}" was ${last.status}`, detail: last.decisionNote || 'No comment.', href: '/requests', ask: 'What happened to my staffing requests?' });
  }
  return items;
}

/** The most important things for this person today, most severe first, at most seven. */
export function buildBriefing(viewer: Viewer): { greeting: string; items: BriefingItem[]; total: number } {
  const ix = getIndex();
  const user = ix.snapshot.users.find((u) => u.id === viewer.userId);
  const all = [...waitingItems(viewer), ...alertItems(viewer)].sort((a, b) => SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity]);
  return { greeting: `Hello ${user?.name.split(' ')[0] ?? ''}`, items: all.slice(0, MAX_ITEMS), total: all.length };
}
