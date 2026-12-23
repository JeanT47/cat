/**
 * Slack-style announcements. Same safety ladder as emails:
 *  1. draft      - written text, nothing leaves the app
 *  2. simulated  - shown in the app's own "Slack" feed, as if posted
 *  3. posted     - really posted to the channel behind SLACK_WEBHOOK_URL, only after a person confirmed this message
 *
 * A webhook can only post to one channel, so direct messages ("@name") can be simulated but not posted for real.
 * Messages never contain deal values or daily rates.
 */
import { getIndex } from '@/db/repository';
import { audit, getSlack, saveSlackDraft, setSlackStatus, type SlackMessage } from '@/db/store';
import { isSigned } from '@/domain/revenue';

export const NEW_DEALS_CHANNEL = '#new-deals';

/** True when a webhook is configured, so a channel message can be posted for real. */
export const slackRealConfigured = (): boolean => Boolean(process.env.SLACK_WEBHOOK_URL);

const firstName = (name: string): string => name.split(' ')[0];

/** Draft for the #new-deals channel: a deal has just been signed, with its dates and how many roles are staffed. */
export function draftDealSigned(actor: string, dealId: string): SlackMessage | undefined {
  const ix = getIndex();
  const deal = ix.deal.get(dealId);
  if (!deal || !isSigned(deal)) return undefined;
  const roles = ix.rolesByDeal.get(deal.id) ?? [];
  const open = roles.filter((r) => (ix.assignmentsByRole.get(r.id) ?? []).length === 0).length;
  const lead = ix.snapshot.users.find((u) => u.id === deal.accountLeadId);
  const client = ix.client.get(deal.clientId);
  const text = [
    `New deal signed: ${deal.name}`,
    `${client?.name}, ${client?.siteCity}. ${deal.start} to ${deal.end}, ${deal.mode}.`,
    `${roles.length} roles: ${roles.length - open} staffed, ${open} still to fill. Account lead: ${lead?.name ?? deal.accountLeadId}.`,
  ].join('\n');
  return saveSlackDraft(actor, { channel: NEW_DEALS_CHANNEL, text, dealId, link: `/deals/${deal.id}` });
}

/** Draft direct message telling a person they are staffed on a deal, with the contact of their staffing manager. */
export function draftStaffedNotice(actor: string, input: { personId: string; roleId: string; start: string; end: string; allocationPct: number }): SlackMessage | undefined {
  const ix = getIndex();
  const person = ix.person.get(input.personId);
  const role = ix.role.get(input.roleId);
  const deal = role && ix.deal.get(role.dealId);
  if (!person || !role || !deal) return undefined;
  const manager = ix.snapshot.users.find((u) => u.role === 'staffing_manager' && u.locationId === person.locationId);
  const text = [
    `Hi ${firstName(person.name)}, you are staffed on ${deal.name} as ${role.seniority} ${ix.skill.get(role.skillId)?.name ?? ''}.`,
    `From ${input.start} to ${input.end}, ${input.allocationPct}% of your time, ${deal.mode}. Client site: ${ix.client.get(deal.clientId)?.siteCity}.`,
    manager ? `Questions: ${manager.name}, your staffing manager.` : '',
  ].filter(Boolean).join('\n');
  return saveSlackDraft(actor, { channel: `@${person.name}`, text, dealId: deal.id, link: `/deals/${deal.id}` });
}

/** Marks the message as shown in the simulated feed. Nothing leaves the app. */
export function simulatePost(actor: string, id: string): void {
  if (!getSlack(id)) throw new Error('Unknown message');
  setSlackStatus(actor, id, 'simulated');
}

/** Posts a channel message to Slack through the webhook. The caller must have asked the user to confirm this exact message. */
export async function postForReal(actor: string, id: string): Promise<void> {
  const message = getSlack(id);
  if (!message) throw new Error('Unknown message');
  if (!slackRealConfigured()) throw new Error('Real posting is not configured (SLACK_WEBHOOK_URL is missing).');
  if (!message.channel.startsWith('#')) throw new Error('A webhook can only post to its channel. Direct messages stay simulated.');
  const response = await fetch(process.env.SLACK_WEBHOOK_URL as string, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ text: `[Cat's-Eye test] ${message.text}` }),
  });
  if (!response.ok) {
    setSlackStatus(actor, id, 'failed', `Slack answered ${response.status}`);
    throw new Error(`Slack answered ${response.status}`);
  }
  setSlackStatus(actor, id, 'posted');
  audit(actor, 'slack.post-real', id, { channel: message.channel });
}
