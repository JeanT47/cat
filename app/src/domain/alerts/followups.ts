/**
 * Questions an alert can send to another tool (Slack). Each rule that has a deal behind it asks the account lead of that deal.
 * The text never contains values, margins or daily rates: it says what happened and asks one thing.
 */
import type { Index } from '../index';
import type { Alert } from './types';

export interface AskSpec {
  recipientId: string;
  recipientName: string;
  /** Slack handle used as the channel of a direct message. */
  channel: string;
  text: string;
}

/** The question an alert proposes, or undefined when it has no one to ask (company-wide alerts, or the account lead is the viewer). */
export function askFor(ix: Index, alert: Alert, viewerId: string): AskSpec | undefined {
  const deal = alert.dealId ? ix.deal.get(alert.dealId) : undefined;
  if (!deal) return undefined;
  const lead = ix.snapshot.users.find((u) => u.id === deal.accountLeadId);
  if (!lead || lead.id === viewerId) return undefined;
  const client = ix.client.get(deal.clientId)?.name ?? 'the client';
  const hello = `Hi ${lead.name.split(' ')[0]},`;

  const question: Record<string, string | undefined> = {
    'low-margin': `The margin on ${deal.name} (${client}) is below our threshold. What is behind it (rates, team mix, something else), and is a fix planned?`,
    'contract-ending': `${deal.name} (${client}) ends on ${deal.end} and no follow-up deal exists. Is an extension or a next phase being discussed?`,
    rolloff: `${deal.name} (${client}) ends on ${deal.end}. Do you expect an extension? It decides what we do with the people leaving the deal.`,
    'unfilled-role': `Some roles on ${deal.name} (${client}) are not staffed yet. Is the start date of ${deal.start} still firm, and is anything changing in the team you need?`,
  };
  const body = question[alert.ruleId];
  if (!body) return undefined;
  return { recipientId: lead.id, recipientName: lead.name, channel: `@${lead.name}`, text: `${hello}\n${body}\nA short reply here is enough.` };
}
