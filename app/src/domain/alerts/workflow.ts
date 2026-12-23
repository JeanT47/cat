/**
 * Life of an alert, shared by everybody who can see it.
 *
 * What is stored is small: a "case" (who looked at it, what they decided) and the questions asked about it on another tool.
 * What the user sees (the stage) is worked out from those and from today's date, so waiting and archiving need no background job.
 *
 *   new -> seen -> waiting (question sent) -> replied | no reply -> resolved -> archived
 *                  snoozed and dismissed are side exits
 */
import { addDays } from '../dates';
import type { IsoDate } from '../types';
import type { Alert } from './types';

/** Days without an answer before a question counts as "no reply". */
export const NO_REPLY_DAYS = 3;
/** Days a resolved or dismissed alert stays visible before it is archived. */
export const ARCHIVE_AFTER_DAYS = 14;
/** Days a snoozed alert stays hidden. */
export const SNOOZE_DAYS = 7;

export type CaseStatus = 'seen' | 'waiting' | 'snoozed' | 'dismissed' | 'resolved' | 'archived';
export type ArchiveReason = 'cleared' | 'aged';

export interface AlertCase {
  key: string;
  status: CaseStatus;
  ownerId?: string;
  note?: string;
  snoozedUntil?: IsoDate;
  updatedAt: string;
  /** The day of the change in the app's calendar (the demo has a fixed "today"). Ages are counted from it. */
  updatedOn: IsoDate;
  updatedBy: string;
  archiveReason?: ArchiveReason;
  /** The alert as last seen, so it can still be shown after its cause is gone. */
  alert: Alert;
}

/** What the model (or nobody) suggests once an answer is in. The person still decides. */
export interface ReplyProposal {
  outcome: 'resolve' | 'keep_open' | 'follow_up';
  summary: string;
}

export interface AlertAsk {
  id: string;
  alertKey: string;
  askedBy: string;
  askedAt: string;
  /** Day in the app's calendar (see `AlertCase.updatedOn`). */
  askedOn: IsoDate;
  recipientId: string;
  messageId: string;
  question: string;
  dueDate: IsoDate;
  replyText?: string;
  repliedAt?: string;
  repliedOn?: IsoDate;
  repliedBy?: string;
  proposal?: ReplyProposal;
}

export type AlertStage = 'new' | 'seen' | 'waiting' | 'replied' | 'no_reply' | 'snoozed' | 'dismissed' | 'resolved' | 'archived';

export const STAGE_LABEL: Record<AlertStage, string> = {
  new: 'New', seen: 'Seen', waiting: 'Waiting for a reply', replied: 'Reply received', no_reply: 'No reply',
  snoozed: 'Snoozed', dismissed: 'Dismissed', resolved: 'Resolved', archived: 'Archived',
};

/** Due date of a question asked today. */
export const dueDateFor = (today: IsoDate): IsoDate => addDays(today, NO_REPLY_DAYS);

/** The stage shown to users, from the stored case, the latest question about the alert, and today's date. */
export function stageOf(c: AlertCase | undefined, ask: AlertAsk | undefined, today: IsoDate): AlertStage {
  if (!c) return 'new';
  const ageDays = (): boolean => c.updatedOn <= addDays(today, -ARCHIVE_AFTER_DAYS);
  switch (c.status) {
    case 'archived': return 'archived';
    case 'resolved': return ageDays() ? 'archived' : 'resolved';
    case 'dismissed': return ageDays() ? 'archived' : 'dismissed';
    case 'snoozed': return (c.snoozedUntil ?? '') <= today ? 'new' : 'snoozed';
    case 'waiting':
      if (ask?.replyText) return 'replied';
      return ask && ask.dueDate <= today ? 'no_reply' : 'waiting';
    default: return 'seen';
  }
}

/** Stages that still call for a human action; seen and waiting alerts are being handled, so they are not counted. */
export const needsAttention = (stage: AlertStage): boolean => stage === 'new' || stage === 'replied' || stage === 'no_reply';
