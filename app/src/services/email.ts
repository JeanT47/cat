/**
 * Emails. Three levels, from safest to least safe:
 *  1. draft      - written text, nothing leaves the app
 *  2. simulated  - marked as "sent" in the outbox, nothing leaves the app
 *  3. real test  - sent with Resend, always to the test inbox in TEST_EMAIL_TO (never to the fake people),
 *                  only when the user confirmed this very message
 */
import { Resend } from 'resend';
import { getIndex } from '@/db/repository';
import { audit, getMessage, setMessageStatus } from '@/db/store';
import { rankCandidates } from '@/domain/match';
import { closenessFor } from './embeddings';
import { isSigned } from '@/domain/revenue';
import type { Viewer } from '@/domain/alerts/engine';
import { candidatePool } from '@/services/plans';

/** True when the three settings needed for a real test send (Resend key, sender, test inbox) are all present. */
export const realSendConfigured = (): boolean => Boolean(process.env.RESEND_API_KEY && senderAddress() && process.env.TEST_EMAIL_TO);

/** Sender address: `EMAIL_FROM`, or `FROM_EMAIL` (the name em-AI uses) so the same settings can be reused. */
const senderAddress = (): string | undefined => process.env.EMAIL_FROM || process.env.FROM_EMAIL;

const TOP_PER_ROLE = 2;

/** Pre-written email from the staffing side to the deal's account lead. */
export function draftForDeal(viewer: Viewer, dealId: string): { to: string; subject: string; body: string } | undefined {
  const ix = getIndex();
  const deal = ix.deal.get(dealId);
  if (!deal) return undefined;
  const today = ix.snapshot.today;
  const period = { start: deal.start > today ? deal.start : today, end: deal.end };
  const lead = ix.snapshot.users.find((u) => u.id === deal.accountLeadId);
  const sender = ix.snapshot.users.find((u) => u.id === viewer.userId);
  const pool = candidatePool(viewer);

  const lines: string[] = [];
  for (const role of ix.rolesByDeal.get(dealId) ?? []) {
    if (isSigned(deal) && (ix.assignmentsByRole.get(role.id) ?? []).length > 0) continue;
    const candidates = rankCandidates(ix, role, deal, pool, period, Math.round(role.fte * 100), TOP_PER_ROLE, closenessFor(role));
    const names = candidates.map((c) => `${c.person.name} (${ix.location.get(c.person.locationId)?.name}, match ${c.match.total})`).join('; ');
    lines.push(`- ${role.seniority} ${ix.skill.get(role.skillId)?.name}: ${names || 'nobody free in my location, may need another office'}`);
  }

  return {
    to: lead?.name ?? deal.accountLeadId,
    subject: `Staffing proposal: ${deal.name}`,
    body: [
      `Hi ${lead?.name.split(' ')[0] ?? ''},`, '',
      `Here is where we stand on "${deal.name}" (${deal.start} to ${deal.end}).`,
      lines.length ? 'Open roles and the people I would propose:' : 'All roles are staffed.', ...lines, '',
      'Tell me if you want to go with these names, or if the client needs something different.', '',
      `Best,`, sender?.name ?? viewer.userId,
    ].join('\n'),
  };
}

/** Marks a message "simulated" and writes an audit entry. Nothing leaves the app. */
export function simulateSend(actor: string, id: string): void {
  setMessageStatus(id, 'simulated');
  audit(actor, 'email.simulate', id, {});
}

/** Sends one message to the test inbox. The caller must have asked the user to confirm this exact message. */
export async function sendTest(actor: string, id: string): Promise<void> {
  const message = getMessage(id);
  if (!message) throw new Error('Unknown message');
  if (!realSendConfigured()) throw new Error('Real sending is not configured (RESEND_API_KEY, EMAIL_FROM and TEST_EMAIL_TO are missing).');
  const resend = new Resend(process.env.RESEND_API_KEY);
  const { error } = await resend.emails.send({
    from: senderAddress() as string,
    to: process.env.TEST_EMAIL_TO as string,
    subject: `[Cat's-Eye test] ${message.subject}`,
    text: `Intended recipient: ${message.to}\n\n${message.body}`,
  });
  if (error) {
    setMessageStatus(id, 'failed', error.message);
    throw new Error(error.message);
  }
  setMessageStatus(id, 'sent');
  audit(actor, 'email.send-test', id, { subject: message.subject });
}
