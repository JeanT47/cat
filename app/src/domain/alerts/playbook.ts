/**
 * What an alert proposes to do, as plain data: which tool of which connector, with which arguments.
 * Nothing here runs anything. A person approves each proposal (`services/alert-actions.ts`), and may edit the one text field it declares.
 * Texts never contain figures: no margin, rate or value.
 */
import { addDays, isWeekend } from '../dates';
import type { Index } from '../index';
import type { IsoDate } from '../types';
import type { Alert } from './types';

export interface ProposedAction {
  /** Unique within one alert. */
  id: string;
  connectorId: string;
  tool: string;
  args: Record<string, unknown>;
  /** One sentence for the person: what approving will do. */
  summary: string;
  /** The one argument the person may edit before approving (a message, a note, a title). */
  editable?: string;
  /** For a question: after it is sent, the alert waits for the answer from this person. */
  waitForReplyFrom?: string;
}

/** The next working day after `today`. */
function nextWeekday(today: IsoDate): IsoDate {
  let day = addDays(today, 1);
  while (isWeekend(day)) day = addDays(day, 1);
  return day;
}

/** What each rule that has a deal behind it asks the account lead of that deal. */
const QUESTION: Record<string, (deal: string, client: string, end: string, start: string) => string | undefined> = {
  'low-margin': (deal, client) => `The margin on ${deal} (${client}) is below our threshold. What is behind it (rates, team mix, something else), and is a fix planned?`,
  'contract-ending': (deal, client, end) => `${deal} (${client}) ends on ${end} and no follow-up deal exists. Is an extension or a next phase being discussed?`,
  rolloff: (deal, client, end) => `${deal} (${client}) ends on ${end}. Do you expect an extension? It decides what we do with the people leaving the deal.`,
  'unfilled-role': (deal, client, _end, start) => `Some roles on ${deal} (${client}) are not staffed yet. Is the start date of ${start} still firm, and is anything changing in the team you need?`,
};

/** The actions an alert proposes to `viewerId`. Empty when the alert has no deal behind it. */
export function playbookFor(ix: Index, alert: Alert, viewerId: string, today: IsoDate): ProposedAction[] {
  const deal = alert.dealId ? ix.deal.get(alert.dealId) : undefined;
  if (!deal) return [];
  const lead = ix.snapshot.users.find((u) => u.id === deal.accountLeadId);
  const viewer = ix.snapshot.users.find((u) => u.id === viewerId);
  const client = ix.client.get(deal.clientId)?.name ?? 'the client';
  const actions: ProposedAction[] = [];

  const question = QUESTION[alert.ruleId]?.(deal.name, client, deal.end, deal.start);
  if (question && lead && lead.id !== viewerId) {
    actions.push({
      id: 'slack.send_dm', connectorId: 'slack', tool: 'send_dm', editable: 'text', waitForReplyFrom: lead.id,
      args: { to: lead.name, text: `Hi ${lead.name.split(' ')[0]},\n${question}\nA short reply here is enough.`, dealId: deal.id, link: alert.link },
      summary: `Ask ${lead.name} on Slack`,
    });
  }
  if (alert.ruleId === 'contract-ending' && lead) {
    actions.push({
      id: 'calendar.create_event', connectorId: 'calendar', tool: 'create_event', editable: 'title',
      args: { title: `Extension talk: ${deal.name}`, date: nextWeekday(today), time: '10:00', minutes: 30, attendees: [lead.name, viewer?.name].filter(Boolean) },
      summary: `Book 30 minutes on ${nextWeekday(today)} to talk about an extension`,
    });
  }
  if (alert.ruleId === 'low-margin' || alert.ruleId === 'contract-ending') {
    const note = alert.ruleId === 'low-margin' ? `Margin below threshold on ${today}: review opened from Cat's-Eye.` : `Contract ends on ${deal.end} with no follow-up: extension talk planned (${today}).`;
    actions.push({
      id: 'crm.add_note', connectorId: 'crm', tool: 'add_note', editable: 'note', args: { dealId: deal.id, note },
      summary: `Add a note to the CRM record of ${deal.name}`,
    });
  }
  return actions;
}
