/**
 * What a person can do with an alert: change its shared status, approve or reject the actions it proposes (a Slack question,
 * a CRM note, a calendar event...), and record the answer to a question.
 * Every function first checks that the viewer is allowed to see the alert, so a key cannot be used to touch somebody else's.
 *
 * Actions run through the connectors in `integrations/`. Nothing runs without a person's approval, and every decision is logged.
 */
import { z } from 'zod';
import { getIndex } from '@/db/repository';
import { clearAlertCase, createAlertAsk, finishAction, getAlertAsk, listActionLog, logAction, saveAlertCase, saveAlertReply, saveReplyProposal } from '@/db/store';
import type { Viewer } from '@/domain/alerts/engine';
import { playbookFor, type ProposedAction } from '@/domain/alerts/playbook';
import { dueDateFor, SNOOZE_DAYS, type ReplyProposal } from '@/domain/alerts/workflow';
import { addDays } from '@/domain/dates';
import type { ChatModel } from '@/llm/mistral';
import { llmConfigured, mistralModel } from '@/llm/mistral';
import { findTool } from '@/integrations/registry';
import { alertFor, type AlertItem } from './alerts';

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

/** A "running" mark older than this no longer blocks a new click (the process that set it probably died). */
const STALE_RUNNING_MS = 120_000;

/**
 * The actions this alert proposes to the viewer: only tools the viewer's role may use, and none already taken.
 * A question stays proposed while the alert is new, seen or unanswered, and disappears while it waits for an answer; the other actions stay until taken.
 */
export function proposalsFor(viewer: Viewer, alert: AlertItem): ProposedAction[] {
  if (!['new', 'seen', 'waiting', 'replied', 'no_reply'].includes(alert.stage)) return [];
  const waiting = alert.stage === 'waiting' || alert.stage === 'replied';
  const ix = getIndex();
  const log = listActionLog(alert.key);
  const taken = (id: string, statuses: string[]) => log.some((e) => e.proposalId === id && statuses.includes(e.status)
    && (e.status !== 'running' || Date.now() - Date.parse(e.decidedAt) < STALE_RUNNING_MS));

  return playbookFor(ix, alert, viewer.userId, ix.snapshot.today)
    .filter((p) => findTool(p.connectorId, p.tool)?.tool.roles.includes(viewer.role))
    .filter((p) => (p.waitForReplyFrom ? !waiting && !taken(p.id, ['running']) : !taken(p.id, ['running', 'done', 'rejected'])));
}

/**
 * Approves or rejects one proposed action. The client only names the action; what runs is looked up again here from the alert,
 * so nobody can ask for a tool the alert did not propose. `edit` replaces the one field the proposal lets a person change.
 * Every decision is written to the action log. Throws with a readable reason when the action fails.
 */
export async function decideAction(viewer: Viewer, key: string, proposalId: string, decision: 'approve' | 'reject', edit?: string): Promise<string> {
  const alert = alertFor(viewer, key);
  const proposal = proposalsFor(viewer, alert).find((p) => p.id === proposalId);
  if (!proposal) throw new Error('This action is no longer available.');
  const today = getIndex().snapshot.today;
  const entry = { alertKey: key, proposalId, connectorId: proposal.connectorId, tool: proposal.tool, summary: proposal.summary };

  if (decision === 'reject') {
    logAction(viewer.userId, today, { ...entry, args: proposal.args, status: 'rejected' });
    return 'Rejected.';
  }

  const args = { ...proposal.args };
  if (edit !== undefined && proposal.editable) args[proposal.editable] = edit.trim();
  const { tool } = findTool(proposal.connectorId, proposal.tool)!;
  const checked = tool.schema.safeParse(args);
  if (!checked.success) throw new Error(`The action is not valid: ${checked.error.issues.map((i) => `${i.path.join('.')} ${i.message}`).join(', ')}`);

  const id = logAction(viewer.userId, today, { ...entry, args, status: 'running' });
  try {
    const result = await tool.run(checked.data, { actor: viewer.userId, today });
    finishAction(viewer.userId, id, { status: 'done', result: result.summary });
    if (proposal.waitForReplyFrom) {
      const messageId = String((result.data as { messageId?: string } | undefined)?.messageId ?? '');
      createAlertAsk(viewer.userId, { alertKey: key, recipientId: proposal.waitForReplyFrom, messageId, question: String(args[proposal.editable ?? 'text']), today, dueDate: dueDateFor(today) });
      saveAlertCase(viewer.userId, alert, today, { status: 'waiting', ownerId: viewer.userId });
    }
    return result.summary;
  } catch (error) {
    finishAction(viewer.userId, id, { status: 'failed', error: (error as Error).message });
    throw error;
  }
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
