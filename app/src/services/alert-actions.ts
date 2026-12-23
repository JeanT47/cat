/**
 * What a person can do with an alert: change its shared status, or ask a question about it on Slack and handle the answer.
 * Every function first checks that the viewer is allowed to see the alert, so a key cannot be used to touch somebody else's.
 *
 * Questions go through the Slack safety ladder (see `services/slack.ts`): a direct message is always simulated, never posted for real.
 */
import { z } from 'zod';
import { getIndex } from '@/db/repository';
import { clearAlertCase, createAlertAsk, getAlertAsk, saveAlertCase, saveAlertReply, saveReplyProposal, saveSlackDraft } from '@/db/store';
import type { Viewer } from '@/domain/alerts/engine';
import { askFor, type AskSpec } from '@/domain/alerts/followups';
import { dueDateFor, SNOOZE_DAYS, type ReplyProposal } from '@/domain/alerts/workflow';
import { addDays } from '@/domain/dates';
import type { ChatModel } from '@/llm/mistral';
import { llmConfigured, mistralModel } from '@/llm/mistral';
import { alertFor, type AlertItem } from './alerts';
import { simulatePost } from './slack';

export type StatusAction = 'seen' | 'snooze' | 'dismiss' | 'resolve' | 'reopen';

/** Changes the shared status of an alert. The person who acts becomes its owner (except on re-open). */
export function changeStatus(viewer: Viewer, key: string, action: StatusAction, note?: string): void {
  const alert = alertFor(viewer, key);
  const today = getIndex().snapshot.today;
  const owner = { ownerId: viewer.userId, note: note?.trim() || undefined };
  switch (action) {
    case 'seen': saveAlertCase(viewer.userId, alert, today, { status: 'seen', ...owner }); break;
    case 'snooze': saveAlertCase(viewer.userId, alert, today, { status: 'snoozed', snoozedUntil: addDays(today, SNOOZE_DAYS), ...owner }); break;
    case 'dismiss': saveAlertCase(viewer.userId, alert, today, { status: 'dismissed', ...owner }); break;
    case 'resolve': saveAlertCase(viewer.userId, alert, today, { status: 'resolved', ...owner }); break;
    case 'reopen': clearAlertCase(viewer.userId, key); break;
  }
}

/** The question this alert proposes to ask, or undefined: nobody to ask, or a question is already waiting for its answer. */
export function proposedAsk(viewer: Viewer, alert: AlertItem): AskSpec | undefined {
  if (alert.stage === 'waiting' || alert.stage === 'replied') return undefined;
  if (alert.stage === 'snoozed' || alert.stage === 'dismissed' || alert.stage === 'resolved' || alert.stage === 'archived') return undefined;
  return askFor(getIndex(), alert, viewer.userId);
}

/**
 * Sends the question (simulated Slack direct message) and puts the alert in "waiting for a reply".
 * The text is the one the person saw and may have edited; it is what is sent.
 */
export function sendAsk(viewer: Viewer, key: string, text: string): void {
  const alert = alertFor(viewer, key);
  const spec = proposedAsk(viewer, alert);
  if (!spec) throw new Error('There is nobody to ask about this alert, or a question is already waiting.');
  const body = text.trim();
  if (!body) throw new Error('The message is empty.');

  const today = getIndex().snapshot.today;
  const message = saveSlackDraft(viewer.userId, { channel: spec.channel, text: body, dealId: alert.dealId, link: alert.link });
  simulatePost(viewer.userId, message.id);
  createAlertAsk(viewer.userId, { alertKey: key, recipientId: spec.recipientId, messageId: message.id, question: body, today, dueDate: dueDateFor(today) });
  saveAlertCase(viewer.userId, alert, today, { status: 'waiting', ownerId: viewer.userId });
}

const Proposal = z.object({ outcome: z.enum(['resolve', 'keep_open', 'follow_up']), summary: z.string().max(300) });

const PROPOSAL_INSTRUCTIONS =
  'A manager asked a colleague a question about an alert, and the colleague answered. Say what to do with the alert. Answer with JSON only: ' +
  '{"outcome":"resolve|keep_open|follow_up","summary":"one sentence in English: what the answer says"}. ' +
  'resolve: the answer explains the situation and a fix or a plan exists, or says there is no problem. ' +
  'keep_open: the cause is explained but the problem is still there with nothing planned. ' +
  'follow_up: the answer is vague, off topic, or raises a new question. A person makes the final decision.';

/** Asks the small model what to do with an answer. Returns undefined when the model is off or its answer is unusable: the person decides alone. */
export async function proposeOutcome(question: string, reply: string, model?: ChatModel): Promise<ReplyProposal | undefined> {
  if (!model && !llmConfigured()) return undefined;
  try {
    const answer = await (model ?? mistralModel('small')).complete([
      { role: 'system', content: PROPOSAL_INSTRUCTIONS },
      { role: 'user', content: `Question:\n${question}\n\nAnswer:\n${reply}` },
    ], []);
    const parsed = Proposal.safeParse(JSON.parse(answer.content.replace(/^```(?:json)?|```$/gm, '').trim()));
    return parsed.success ? parsed.data : undefined;
  } catch {
    return undefined;
  }
}

/** Records the answer to a question (typed in by the person who got it, or later read from Slack) and asks the model for a suggestion. */
export async function recordReply(viewer: Viewer, askId: string, text: string, model?: ChatModel): Promise<ReplyProposal | undefined> {
  const ask = getAlertAsk(askId);
  if (!ask) throw new Error('Unknown question.');
  alertFor(viewer, ask.alertKey);
  if (ask.replyText) throw new Error('This question already has an answer.');
  const reply = text.trim();
  if (!reply) throw new Error('The answer is empty.');

  saveAlertReply(viewer.userId, askId, reply, getIndex().snapshot.today);
  const proposal = await proposeOutcome(ask.question, reply, model);
  if (proposal) saveReplyProposal(askId, proposal);
  return proposal;
}
