import { describe, expect, it } from 'vitest';
import { addDays } from '../dates';
import { ARCHIVE_AFTER_DAYS, dueDateFor, NO_REPLY_DAYS, needsAttention, stageOf, type AlertAsk, type AlertCase } from '../alerts/workflow';
import type { Alert } from '../alerts/types';

const TODAY = '2027-01-11';
const alert: Alert = { key: 'low-margin:d1', ruleId: 'low-margin', severity: 'warning', audience: ['leadership'], title: 't', detail: 'd', evidence: [], date: TODAY };
const caseOf = (status: AlertCase['status'], updatedAt = `${TODAY}T09:00:00.000Z`, extra: Partial<AlertCase> = {}): AlertCase =>
  ({ key: alert.key, status, updatedAt, updatedOn: updatedAt.slice(0, 10), updatedBy: 'lead1', alert, ...extra });
const askOf = (extra: Partial<AlertAsk> = {}): AlertAsk =>
  ({ id: 'a1', alertKey: alert.key, askedBy: 'lead1', askedAt: `${TODAY}T09:00:00.000Z`, askedOn: TODAY, recipientId: 'al01', messageId: 'm1', question: 'why?', dueDate: dueDateFor(TODAY), ...extra });

describe('alert stage', () => {
  it('an alert nobody touched is new', () => {
    expect(stageOf(undefined, undefined, TODAY)).toBe('new');
  });

  it('a question waits for its answer, then counts as no reply once its due date is reached', () => {
    expect(dueDateFor(TODAY)).toBe(addDays(TODAY, NO_REPLY_DAYS));
    expect(stageOf(caseOf('waiting'), askOf(), TODAY)).toBe('waiting');
    expect(stageOf(caseOf('waiting'), askOf(), addDays(TODAY, NO_REPLY_DAYS - 1))).toBe('waiting');
    expect(stageOf(caseOf('waiting'), askOf(), addDays(TODAY, NO_REPLY_DAYS))).toBe('no_reply');
  });

  it('an answer wins over the due date', () => {
    const answered = askOf({ replyText: 'Rates were cut in November', repliedAt: `${TODAY}T10:00:00.000Z` });
    expect(stageOf(caseOf('waiting'), answered, addDays(TODAY, 30))).toBe('replied');
  });

  it('a snoozed alert comes back on its date', () => {
    const snoozed = caseOf('snoozed', undefined, { snoozedUntil: addDays(TODAY, 7) });
    expect(stageOf(snoozed, undefined, TODAY)).toBe('snoozed');
    expect(stageOf(snoozed, undefined, addDays(TODAY, 7))).toBe('new');
  });

  it('resolved and dismissed alerts are archived after the delay', () => {
    for (const status of ['resolved', 'dismissed'] as const) {
      expect(stageOf(caseOf(status), undefined, addDays(TODAY, ARCHIVE_AFTER_DAYS - 1))).toBe(status);
      expect(stageOf(caseOf(status), undefined, addDays(TODAY, ARCHIVE_AFTER_DAYS))).toBe('archived');
    }
  });

  it('only new, answered and unanswered alerts call for an action', () => {
    expect((['new', 'replied', 'no_reply'] as const).every(needsAttention)).toBe(true);
    expect((['seen', 'waiting', 'snoozed', 'dismissed', 'resolved', 'archived'] as const).some(needsAttention)).toBe(false);
  });
});
