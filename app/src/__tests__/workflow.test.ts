/**
 * End-to-end checks on a freshly seeded database (a temporary copy, never the demo one):
 * meeting text -> proposals -> accept -> deal signed -> Slack draft; absences; staffing -> notice; briefing; assistant tools.
 * The language model is replaced by a stub that answers with fixed JSON.
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { ChatModel } from '@/llm/mistral';

const manager = { userId: 'sm-paris', role: 'staffing_manager' as const, locationId: 'paris' };
const lead = { userId: 'al01', role: 'account_lead' as const };

const stubReturning = (changes: unknown[]): ChatModel => ({ complete: async () => ({ content: JSON.stringify({ changes }), toolCalls: [] }) });

const dbPath = path.join(os.tmpdir(), `cats-eye-test-${process.pid}.db`);

afterAll(() => fs.rmSync(dbPath, { force: true }));

beforeAll(() => {
  process.env.STAFFING_DB = dbPath;
  execFileSync('npx', ['tsx', 'src/seed/run.ts'], { env: { ...process.env, STAFFING_DB: dbPath }, cwd: process.cwd(), stdio: 'ignore' });
}, 120_000);

describe('meeting -> changes -> Slack', () => {
  it('signing a pipeline deal drafts the #new-deals message, without any money figure', async () => {
    const { getIndex } = await import('@/db/repository');
    const { acceptChange, extractChanges } = await import('@/services/ingest');
    const { listSlack } = await import('@/db/store');
    const deal = getIndex().snapshot.deals.find((d) => d.status === 'negotiation');
    expect(deal).toBeDefined();

    const [change] = await extractChanges(manager, 'transcript', 'The client signed.', stubReturning([{ type: 'deal_update', dealId: deal!.id, status: 'signed', evidence: 'The client signed' }]));
    expect(() => acceptChange(lead, change.id)).toThrow(); // an account lead cannot change deals

    acceptChange(manager, change.id);
    const after = getIndex().deal.get(deal!.id)!;
    expect(after.status).toBe('signed');
    expect(after.probability).toBe(1);

    const message = listSlack().find((m) => m.dealId === deal!.id);
    expect(message?.channel).toBe('#new-deals');
    expect(message?.status).toBe('draft');
    expect(message?.text).toContain(deal!.name);
    expect(message?.text).not.toMatch(/\$|value|rate/i);
  });

  it('drops proposals that mention things that do not exist', async () => {
    const { extractChanges } = await import('@/services/ingest');
    const made = await extractChanges(manager, 'email', 'x', stubReturning([{ type: 'deal_update', dealId: 'nope', status: 'lost', evidence: 'x' }]));
    expect(made).toHaveLength(0);
  });

  it('an accepted absence is recorded for the person', async () => {
    const { getIndex } = await import('@/db/repository');
    const { acceptChange, extractChanges } = await import('@/services/ingest');
    const person = getIndex().snapshot.people[0];
    const before = (getIndex().absencesByPerson.get(person.id) ?? []).length;
    const [change] = await extractChanges(manager, 'email', 'x', stubReturning([{ type: 'absence', personId: person.id, start: '2027-03-01', end: '2027-03-05', absenceType: 'leave', evidence: 'x' }]));
    acceptChange(manager, change.id);
    expect((getIndex().absencesByPerson.get(person.id) ?? []).length).toBe(before + 1);
  });
});

describe('staffing a role', () => {
  it('applying a plan line drafts a direct message to the person', async () => {
    const { getIndex } = await import('@/db/repository');
    const { createPlan, applyPlanLine } = await import('@/services/plans');
    const { listSlack } = await import('@/db/store');
    const ix = getIndex();
    const deal = ix.snapshot.deals.find((d) => d.status === 'active' && (ix.rolesByDeal.get(d.id) ?? []).some((r) => (ix.assignmentsByRole.get(r.id) ?? []).length === 0));
    expect(deal).toBeDefined();
    const plan = createPlan(manager, deal!.id);
    const line = plan.plan.find((l) => l.personId);
    expect(line).toBeDefined();
    applyPlanLine(manager, plan.id, line!.roleId, line!.personId!);
    const person = getIndex().person.get(line!.personId!)!;
    expect(listSlack().some((m) => m.channel === `@${person.name}`)).toBe(true);
  });
});

describe('home briefing and assistant tools', () => {
  it('every role gets a briefing with a page to open for each item', async () => {
    const { buildBriefing } = await import('@/services/briefing');
    for (const viewer of [manager, lead, { userId: 'lead1', role: 'leadership' as const }]) {
      const briefing = buildBriefing(viewer);
      expect(briefing.items.length).toBeGreaterThan(0);
      expect(briefing.items.every((i) => i.href.startsWith('/'))).toBe(true);
    }
  });

  it('search returns links, and an account lead cannot read a person they may not see', async () => {
    const { getIndex } = await import('@/db/repository');
    const { runTool } = await import('@/llm/tools');
    const deal = getIndex().snapshot.deals[0];
    const found = runTool('search', { query: deal.name.slice(0, 6) }, { userId: 'lead1', role: 'leadership' }) as { link: string }[];
    expect(found.length).toBeGreaterThan(0);
    expect(found.every((f) => f.link.startsWith('/'))).toBe(true);

    const hidden = getIndex().snapshot.people.find((p) => !(runTool('get_person', { personId: p.id }, lead) as { id?: string }).id);
    expect(hidden).toBeDefined();
  });

  it('only managers can prepare a plan; the plan changes nothing by itself', async () => {
    const { getIndex } = await import('@/db/repository');
    const { runTool } = await import('@/llm/tools');
    const ix = getIndex();
    const deal = ix.snapshot.deals.find((d) => d.status === 'active')!;
    const before = ix.snapshot.assignments.length;
    expect((runTool('prepare_staffing_plan', { dealId: deal.id }, lead) as { error: string }).error).toMatch(/not allowed/);
    const result = runTool('prepare_staffing_plan', { dealId: deal.id }, { userId: 'lead1', role: 'leadership' }) as { link: string };
    expect(result.link).toMatch(/^\/validations\//);
    expect(getIndex().snapshot.assignments.length).toBe(before);
  });
});

describe('planning', () => {
  it('a staffing manager sees only the people of his location, soonest start or end first, with no cost', async () => {
    const { getIndex } = await import('@/db/repository');
    const { buildPlanning } = await import('@/services/planning-view');
    const view = buildPlanning(getIndex(), 'paris', 'paris');
    expect(view.rows.length).toBe(getIndex().snapshot.people.filter((p) => p.locationId === 'paris').length);
    expect(view.rows.every((r) => r.locationId === 'paris')).toBe(true);
    expect(JSON.stringify(view)).not.toMatch(/dailyCost|valueUsd|dailyRate/);

    const days = view.rows.map((r) => r.nextEvent?.inDays ?? Infinity);
    expect(days).toEqual([...days].sort((a, b) => a - b));
    expect(view.counts.startingSoon).toBe(view.rows.filter((r) => r.items.some((i) => i.status === 'starting-soon')).length);
  });

  it('missions of one person never overlap on the same lane', async () => {
    const { getIndex } = await import('@/db/repository');
    const { buildPlanning } = await import('@/services/planning-view');
    for (const row of buildPlanning(getIndex(), 'all', 'paris').rows) {
      for (const a of row.items) {
        for (const b of row.items) {
          if (a.id < b.id && a.lane === b.lane) expect(a.end < b.start || b.end < a.start, `${row.name}: ${a.id} / ${b.id}`).toBe(true);
        }
      }
    }
  });

  it('shows the time zone of each person and the gap to the reference location', async () => {
    const { getIndex } = await import('@/db/repository');
    const { buildPlanning } = await import('@/services/planning-view');
    const view = buildPlanning(getIndex(), 'all', 'paris');
    const singapore = view.zones.find((z) => z.locationId === 'singapore')!;
    expect(singapore.zone).toBe('UTC+8');
    expect(singapore.fromReference).toBe(7);
    expect(view.zones.find((z) => z.locationId === 'paris')!.fromReference).toBe(0);
  });
});

describe('alerts per role', () => {
  const leadership = { userId: 'lead1', role: 'leadership' as const };

  it('Leadership only gets aggregated, business alerts', async () => {
    const { alertsFor } = await import('@/services/alerts');
    const ruleIds = new Set(alertsFor(leadership).map((a) => a.ruleId));
    for (const personLevel of ['rolloff', 'long-bench', 'over-allocation', 'unfilled-role', 'weak-match', 'contract-ending', 'leave-collision', 'tz-overlap', 'request-waiting']) {
      expect(ruleIds.has(personLevel), personLevel).toBe(false);
    }
    expect(ruleIds.has('staffing-vs-target')).toBe(true);
    expect(ruleIds.has('open-roles-impact')).toBe(true);
    expect(ruleIds.has('bench-cost')).toBe(true);
  });

  it('a Leadership alert never names a person or links to a person page', async () => {
    const { getIndex } = await import('@/db/repository');
    const { alertsFor } = await import('@/services/alerts');
    const names = getIndex().snapshot.people.map((p) => p.name);
    for (const alert of alertsFor(leadership)) {
      const text = [alert.title, alert.detail, ...alert.evidence.map((e) => `${e.label} ${e.value}`)].join(' ');
      expect(names.find((n) => text.includes(n)), `${alert.key}: ${text}`).toBeUndefined();
      expect(alert.link ?? '', alert.key).not.toMatch(/^\/(people|planning)/);
    }
  });

  it('staffing managers and account leads keep their detailed alerts', async () => {
    const { alertsFor } = await import('@/services/alerts');
    const manager = alertsFor({ userId: 'sm-paris', role: 'staffing_manager', locationId: 'paris' }).map((a) => a.ruleId);
    expect(manager).toContain('rolloff');
    expect(manager).toContain('weak-match');
    const accountLead = alertsFor(lead).map((a) => a.ruleId);
    expect(accountLead.every((r) => ['unfilled-role', 'weak-match', 'contract-ending'].includes(r))).toBe(true);
  });
});

/** A fake embedding model: words hashed into 64 slots, so texts that share words are close. No network. */
function fakeEmbedder(model = 'fake-embed') {
  const calls: string[][] = [];
  return {
    model,
    calls,
    async embed(texts: string[]) {
      calls.push(texts);
      const vectors = texts.map((text) => {
        const v = new Array<number>(64).fill(0);
        for (const word of text.toLowerCase().match(/[a-z]+/g) ?? []) v[[...word].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 64, 7)] += 1;
        return v;
      });
      return { vectors, tokens: texts.join(' ').split(/\s+/).length };
    },
  };
}

describe('search by meaning', () => {
  const leadership = { userId: 'lead1', role: 'leadership' as const };

  it('indexes everything once, then only what changed', async () => {
    const { embeddingStatus, syncEmbeddings } = await import('@/services/embeddings');
    process.env.MISTRAL_MODEL_EMBED = 'fake-embed'; // the status compares with the configured embedding model
    expect(embeddingStatus().pending).toBeGreaterThan(0);

    const first = fakeEmbedder();
    const result = await syncEmbeddings('test', first);
    expect(result.embedded).toBeGreaterThan(400);
    expect(result.unchanged).toBe(0);
    expect(embeddingStatus().pending).toBe(0);

    const second = fakeEmbedder();
    const again = await syncEmbeddings('test', second);
    expect(again.embedded).toBe(0);
    expect(second.calls).toHaveLength(0); // nothing was sent to the model

    const other = await syncEmbeddings('test', fakeEmbedder('another-model'));
    expect(other.embedded).toBe(result.embedded); // a new model means new vectors
    delete process.env.MISTRAL_MODEL_EMBED;
  });

  it('writes an audit entry with the tokens used', async () => {
    const { db } = await import('@/db/client');
    const row = db().prepare("SELECT detail FROM audit_log WHERE action = 'embeddings.sync' ORDER BY id LIMIT 1").get() as { detail: string };
    expect(JSON.parse(row.detail).tokens).toBeGreaterThan(0);
  });

  it('sends no name, email or cost to the model', async () => {
    const { getIndex } = await import('@/db/repository');
    const { embeddingItems } = await import('@/services/embeddings');
    const ix = getIndex();
    const text = embeddingItems(ix).map((i) => i.text).join('\n');
    const person = ix.snapshot.people[0];
    expect(text).not.toContain(person.name);
    expect(text).not.toContain(person.email);
    expect(text).not.toContain(String(person.dailyCost));
  });

  it('gives a closeness for each person to an open role', async () => {
    const { getIndex } = await import('@/db/repository');
    const { closenessFor } = await import('@/services/embeddings');
    const ix = getIndex();
    const role = ix.snapshot.roles.find((r) => !['completed', 'lost'].includes(ix.deal.get(r.dealId)?.status ?? ''))!;
    const closeness = closenessFor(role);
    expect(closeness?.size).toBe(ix.snapshot.people.length);
  });

  it('finds people by meaning and shows an account lead only people they may see', async () => {
    const { getIndex } = await import('@/db/repository');
    const { searchByMeaning } = await import('@/services/embeddings');
    const { visiblePeople } = await import('@/services/rights');
    const ix = getIndex();
    const all = await searchByMeaning(leadership, 'security engineer banking', 'people', 400, fakeEmbedder(), ix);
    expect(all.length).toBeGreaterThan(100);
    const mine = await searchByMeaning(lead, 'security engineer banking', 'people', 400, fakeEmbedder(), ix);
    const allowed = new Set(visiblePeople(ix, lead).map((p) => p.id));
    expect(mine.length).toBeLessThan(all.length);
    expect(mine.every((h) => allowed.has(h.id))).toBe(true);
  });

  it('lists similar missions without the deal itself, and only missions the viewer may see', async () => {
    const { getIndex } = await import('@/db/repository');
    const { similarDeals } = await import('@/services/embeddings');
    const { visibleDeals } = await import('@/services/rights');
    const ix = getIndex();
    const deal = visibleDeals(ix, lead).find((d) => d.status !== 'lost')!;
    const similar = similarDeals(lead, deal.id, 5, ix);
    expect(similar.length).toBeGreaterThan(0);
    expect(similar.some((s) => s.dealId === deal.id)).toBe(false);
    const allowed = new Set(visibleDeals(ix, lead).map((d) => d.id));
    expect(similar.every((s) => allowed.has(s.dealId))).toBe(true);
  });

  it('the assistant tool refuses politely without a key', async () => {
    const { runTool } = await import('@/llm/tools');
    const previous = process.env.MISTRAL_API_KEY;
    delete process.env.MISTRAL_API_KEY;
    try {
      expect(await runTool('search_by_meaning', { query: 'python expert', type: 'people' }, leadership)).toEqual({ error: 'Search by meaning is not configured.' });
    } finally {
      if (previous !== undefined) process.env.MISTRAL_API_KEY = previous;
    }
  });

  it('a tool failure comes back as an error answer, not as a crash', async () => {
    const { runTool } = await import('@/llm/tools');
    expect(await runTool('search_by_meaning', { query: 'x', type: 'people' }, leadership)).toHaveProperty('error');
  });
});

describe('alert follow-up', () => {
  const stage = async (viewer: Parameters<typeof import('@/services/alerts').alertsFor>[0], key: string) => {
    const { alertFor } = await import('@/services/alerts');
    return alertFor(viewer, key);
  };
  const leadershipViewer = { userId: 'lead1', role: 'leadership' as const };
  const proposalStub = (outcome: string): ChatModel => ({ complete: async () => ({ content: JSON.stringify({ outcome, summary: 'Rates were cut.' }), toolCalls: [] }) });

  const askable = async (viewer: typeof manager) => {
    const { alertsFor } = await import('@/services/alerts');
    const { proposalsFor } = await import('@/services/alert-actions');
    const alert = alertsFor(viewer).find((a) => proposalsFor(viewer, a).some((p) => p.waitForReplyFrom));
    expect(alert, 'the viewer has an alert that proposes a question').toBeDefined();
    return { alert: alert!, proposal: proposalsFor(viewer, alert!).find((p) => p.waitForReplyFrom)! };
  };

  it('approving the Slack question runs it (simulated), puts the alert on hold once, and the answer comes back to the person who asked', async () => {
    const { alertsFor } = await import('@/services/alerts');
    const { decideAction, recordReply, changeStatus } = await import('@/services/alert-actions');
    const { listSlack, listAlertAsks, listActionLog } = await import('@/db/store');

    const { alert, proposal } = await askable(manager);
    expect(String(proposal.args.text)).not.toMatch(/\$|%|daily rate/i); // no figures in a message

    await decideAction(manager, alert.key, proposal.id, 'approve');
    expect((await stage(manager, alert.key)).stage).toBe('waiting');
    expect(listSlack().find((m) => m.channel === `@${proposal.args.to}`)?.status).toBe('simulated'); // a direct message never leaves the app
    expect(listActionLog(alert.key).find((e) => e.proposalId === proposal.id)).toMatchObject({ status: 'done', decidedBy: manager.userId });
    await expect(decideAction(manager, alert.key, proposal.id, 'approve')).rejects.toThrow(); // one question at a time

    const ask = listAlertAsks().find((a) => a.alertKey === alert.key)!;
    expect(await recordReply(manager, ask.id, 'Rates were cut in November to win the extension.', proposalStub('resolve'))).toMatchObject({ outcome: 'resolve' });
    const answered = await stage(manager, alert.key);
    expect(answered.stage).toBe('replied');
    expect(answered.ask?.proposal?.summary).toBe('Rates were cut.');

    changeStatus(manager, alert.key, 'resolve', 'Explained by the extension discount');
    expect(alertsFor(manager).some((a) => a.key === alert.key)).toBe(false);
    const closed = alertsFor(manager, 'closed').find((a) => a.key === alert.key);
    expect(closed?.stage).toBe('resolved');
    expect(closed?.case).toMatchObject({ ownerId: manager.userId, note: 'Explained by the extension discount' });
  });

  it('a person can edit the message before approving, and only that field', async () => {
    const { decideAction } = await import('@/services/alert-actions');
    const { listActionLog } = await import('@/db/store');
    const { alert, proposal } = await askable(manager);
    await decideAction(manager, alert.key, proposal.id, 'approve', 'Hi, quick question: is the extension signed?');
    const entry = listActionLog(alert.key).find((e) => e.proposalId === proposal.id && e.status === 'done')!;
    expect(entry.args.text).toBe('Hi, quick question: is the extension signed?');
    expect(entry.args.to).toBe(proposal.args.to);
  });

  it('a rejected action is logged and not proposed again; an action that fails says why', async () => {
    const { alertsFor } = await import('@/services/alerts');
    const { decideAction, proposalsFor } = await import('@/services/alert-actions');
    const { listActionLog } = await import('@/db/store');
    const alert = alertsFor(leadershipViewer).find((a) => proposalsFor(leadershipViewer, a).some((p) => p.id === 'crm.add_note'))!;
    expect(alert).toBeDefined();
    await decideAction(leadershipViewer, alert.key, 'crm.add_note', 'reject');
    expect(listActionLog(alert.key).at(-1)).toMatchObject({ proposalId: 'crm.add_note', status: 'rejected' });
    expect(proposalsFor(leadershipViewer, alert).some((p) => p.id === 'crm.add_note')).toBe(false);

    const other = alertsFor(leadershipViewer).find((a) => a.key !== alert.key && proposalsFor(leadershipViewer, a).some((p) => p.id === 'crm.add_note'))!;
    await expect(decideAction(leadershipViewer, other.key, 'crm.add_note', 'approve', '   ')).rejects.toThrow(/not valid/);
    await expect(decideAction(leadershipViewer, other.key, 'github.delete_repo', 'approve')).rejects.toThrow(/no longer available/); // the body cannot name a tool
  });

  it('an answer the model cannot read still gets saved, with no suggestion', async () => {
    const { decideAction, recordReply } = await import('@/services/alert-actions');
    const { listAlertAsks } = await import('@/db/store');
    const { alert, proposal } = await askable(manager);
    await decideAction(manager, alert.key, proposal.id, 'approve', 'Hi, any news?');
    const ask = listAlertAsks().find((a) => a.alertKey === alert.key)!;
    const broken: ChatModel = { complete: async () => ({ content: 'not json', toolCalls: [] }) };
    expect(await recordReply(manager, ask.id, 'Yes, it is fine.', broken)).toBeUndefined();
    expect((await stage(manager, alert.key)).ask?.replyText).toBe('Yes, it is fine.');
  });

  it('nobody can touch an alert they cannot see, and the status is shared', async () => {
    const { alertsFor } = await import('@/services/alerts');
    const { changeStatus } = await import('@/services/alert-actions');
    const rolloff = alertsFor(manager).find((a) => a.ruleId === 'rolloff')!;
    expect(() => changeStatus({ userId: 'al-nobody', role: 'account_lead' }, rolloff.key, 'resolve')).toThrow();
    changeStatus(manager, rolloff.key, 'seen');
    const other = { userId: 'sm-other', role: 'staffing_manager' as const, locationId: manager.locationId };
    expect(alertsFor(other).find((a) => a.key === rolloff.key)?.stage).toBe('seen');
    expect(alertsFor(other).find((a) => a.key === rolloff.key)?.case?.ownerId).toBe(manager.userId);
  });

  it('an alert whose cause is gone is archived, stays readable, and comes back if the cause comes back', async () => {
    const { alertsFor } = await import('@/services/alerts');
    const { saveAlertCase } = await import('@/db/store');
    const gone = { ...alertsFor(manager)[0], key: 'rolloff:vanished-deal', title: 'Vanished deal ends soon' };
    saveAlertCase(manager.userId, gone, '2027-01-11', { status: 'seen' });
    const archived = alertsFor(manager, 'closed').find((a) => a.key === gone.key);
    expect(archived?.stage).toBe('archived');
    expect(archived?.case?.archiveReason).toBe('cleared');
    expect(alertsFor(manager).some((a) => a.key === gone.key)).toBe(false);

    const active = alertsFor(manager).find((a) => a.stage === 'new')!;
    saveAlertCase('system', active, '2027-01-11', { status: 'archived', archiveReason: 'cleared' });
    expect(alertsFor(manager).find((a) => a.key === active.key)?.stage).toBe('new');
  });
});

describe('skills: draft, review, run, switch off', () => {
  const leadership = { userId: 'lead1', role: 'leadership' as const };
  const input = { name: 'Late roles', description: 'Roles that are late', instructions: 'List the open roles that are late for my clients.', allowedTools: ['search'], allowedRoles: ['account_lead' as const], scope: 'shared' as const };

  it('a shared skill waits for a manager, cannot run before, then runs for the roles it names', async () => {
    const skills = await import('@/services/skills');
    const saved = skills.saveDraft(lead, input);
    expect(saved.status).toBe('draft');
    expect(() => skills.review(manager, saved.id, 'approve')).toThrow(); // a draft is not waiting for review
    expect(skills.submit(lead, saved.id).status).toBe('proposed');
    expect(skills.runnableSkills(lead).some((s) => s.id === saved.id)).toBe(false);
    expect(() => skills.review(lead, saved.id, 'approve')).toThrow(); // no self-approval
    expect(() => skills.review(manager, saved.id, 'reject')).toThrow(); // a rejection needs a reason
    expect(skills.review(manager, saved.id, 'approve').status).toBe('active');
    expect(skills.runnableSkills(lead).some((s) => s.id === saved.id)).toBe(true);
    expect(skills.skillCardsFor(lead).find((s) => s.id === saved.id)?.history.map((h) => h.action)).toEqual(['submitted', 'approved']);
  });

  it('a rejected skill goes back to draft with the reason; editing an approved shared skill sends it back to review', async () => {
    const skills = await import('@/services/skills');
    const saved = skills.saveDraft(lead, { ...input, name: 'Rejected one' });
    skills.submit(lead, saved.id);
    expect(skills.review(manager, saved.id, 'reject', 'Too wide').status).toBe('draft');
    skills.submit(lead, saved.id);
    skills.review(leadership, saved.id, 'approve');
    const changed = skills.saveDraft(lead, { ...input, id: saved.id, name: 'Rejected one', instructions: 'Something else, still harmless.' });
    expect(changed.status).toBe('draft');
    expect(skills.runnableSkills(lead).some((s) => s.id === saved.id)).toBe(false);
  });

  it('a personal skill needs no review and runs for its owner only; its tools cannot go beyond the owner role', async () => {
    const skills = await import('@/services/skills');
    const mine = skills.saveDraft(lead, { ...input, name: 'Mine', scope: 'personal' });
    expect(skills.submit(lead, mine.id).status).toBe('active');
    expect(skills.runnableSkills(lead).some((s) => s.id === mine.id)).toBe(true);
    expect(skills.runnableSkills(manager).some((s) => s.id === mine.id)).toBe(false);
    expect(skills.saveDraft(lead, { ...input, id: mine.id, name: 'Mine', scope: 'personal' }).status).toBe('active'); // a personal change keeps running
    expect(() => skills.saveDraft(lead, { ...input, name: 'Too much', allowedTools: ['no_such_tool'] })).toThrow();
    expect(() => skills.saveDraft(manager, { ...input, id: mine.id })).toThrow(); // not the owner
  });

  it('Leadership can switch off a skill; the assistant then refuses it', async () => {
    const skills = await import('@/services/skills');
    const { ask } = await import('@/llm/assistant');
    const saved = skills.saveDraft(lead, { ...input, name: 'To switch off' });
    skills.submit(lead, saved.id);
    skills.review(manager, saved.id, 'approve');
    expect(() => skills.retire({ userId: 'al02', role: 'account_lead' }, saved.id)).toThrow();
    expect(skills.retire(leadership, saved.id, 'Not needed').status).toBe('retired');
    const model: ChatModel = { complete: async () => ({ content: 'ok', toolCalls: [] }) };
    await expect(ask(lead, [{ role: 'user', content: 'hi' }], saved.id, model)).rejects.toThrow(/not active/);
  });
});

describe('assistant loop limit', () => {
  it('on the last round the model gets no tools and must answer with what it found', async () => {
    const { ask } = await import('@/llm/assistant');
    const seen: number[] = [];
    const greedy: ChatModel = {
      complete: async (_messages, tools) => {
        seen.push(tools.length);
        return tools.length ? { content: '', toolCalls: [{ id: `c${seen.length}`, name: 'get_alerts', arguments: {} }] } : { content: 'Here is what I found.', toolCalls: [] };
      },
    };
    const reply = await ask({ userId: 'lead1', role: 'leadership' }, [{ role: 'user', content: 'Help me with an alert' }], undefined, greedy);
    expect(reply.text).toBe('Here is what I found.');
    expect(seen[seen.length - 1]).toBe(0);
    expect(reply.trace.length).toBeGreaterThan(0);
  });
});

describe('shared staffing proposals', () => {
  const used = new Set<string>();

  /** A proposal of the viewer's own on a signed deal that still has people to place (each test takes a different deal). */
  async function newProposal(viewer: { userId: string; role: 'staffing_manager' | 'leadership'; locationId?: string }) {
    const { getIndex } = await import('@/db/repository');
    const { createPlan } = await import('@/services/plans');
    const { createForPlan } = await import('@/services/proposals');
    const { isSigned } = await import('@/domain/revenue');
    for (const deal of getIndex().snapshot.deals.filter((d) => isSigned(d) && !used.has(d.id))) {
      const plan = createPlan(viewer, deal.id);
      if (!plan.plan.some((l) => l.personId)) continue;
      used.add(deal.id);
      return { proposal: createForPlan(viewer, plan.id), deal, plan };
    }
    throw new Error('No deal to test with');
  }

  const otherManager = () => import('@/db/repository').then(({ getIndex }) => {
    const u = getIndex().snapshot.users.find((x) => x.role === 'staffing_manager' && x.id !== manager.userId)!;
    return { userId: u.id, role: 'staffing_manager' as const, locationId: u.locationId };
  });

  it('the assistant tool makes one proposal per plan and the manager applies it at once: staffing changes and the information goes out', async () => {
    const { getIndex } = await import('@/db/repository');
    const { apply, cardOf, createForPlan } = await import('@/services/proposals');
    const { listSlack } = await import('@/db/store');
    const { proposal, plan } = await newProposal(manager);
    expect(createForPlan(manager, plan.id).id).toBe(proposal.id);
    const card = cardOf(manager, proposal.id);
    expect(card.status).toBe('draft');
    expect(card.can.apply).toBe(true);
    expect(card.info.email?.subject).toContain('Staffing confirmed');

    const placed = plan.plan.filter((l) => l.personId);
    const slackBefore = new Set(listSlack().map((m) => m.id));
    const result = await apply(manager, proposal.id, true);
    expect(result.assigned).toBe(placed.length);
    expect(cardOf(manager, proposal.id).status).toBe('applied');
    for (const l of placed) expect((getIndex().assignmentsByRole.get(l.roleId) ?? []).some((a) => a.personId === l.personId)).toBe(true);
    const sent = listSlack().filter((m) => !slackBefore.has(m.id) && m.channel.startsWith('@'));
    expect(sent).toHaveLength(placed.length);
    expect(sent.every((m) => m.status === 'simulated')).toBe(true);
    await expect(apply(manager, proposal.id, true)).rejects.toThrow(/cannot be applied/);
  });

  it('shared: everybody invited must approve before the creator can apply; strangers cannot even open it', async () => {
    const { apply, cardOf, decide, share } = await import('@/services/proposals');
    const { proposal } = await newProposal(manager);
    const colleague = await otherManager();
    share(manager, proposal.id, [colleague.userId], 'Can you check the Singapore people?');
    expect(cardOf(manager, proposal.id).status).toBe('shared');
    expect(cardOf(manager, proposal.id).can.apply).toBe(false);
    await expect(apply(manager, proposal.id, false)).rejects.toThrow();
    expect(cardOf(colleague, proposal.id).can.decide).toBe(true);
    expect(cardOf(colleague, proposal.id).comments[0].text).toContain('Singapore');
    expect(() => cardOf(lead, proposal.id)).toThrow(/Unknown proposal/);
    expect(() => decide(manager, proposal.id, 'approve')).toThrow(); // the creator is not a reviewer
    decide(colleague, proposal.id, 'approve');
    expect(cardOf(manager, proposal.id).status).toBe('approved');
    expect((await apply(manager, proposal.id, false)).assigned).toBeGreaterThan(0);
  });

  it('one refusal stops it, needs a reason, and the creator can share again', async () => {
    const { cardOf, decide, share } = await import('@/services/proposals');
    const { proposal } = await newProposal(manager);
    const colleague = await otherManager();
    share(manager, proposal.id, [colleague.userId]);
    expect(() => decide(colleague, proposal.id, 'reject')).toThrow(/why/);
    decide(colleague, proposal.id, 'reject', 'This person is booked next month');
    expect(cardOf(manager, proposal.id).status).toBe('rejected');
    expect(cardOf(manager, proposal.id).reviews[0].comment).toContain('booked');
    share(manager, proposal.id, [colleague.userId]);
    expect(cardOf(manager, proposal.id).status).toBe('shared');
    expect(cardOf(manager, proposal.id).reviews[0].decision).toBe('pending');
  });

  it('only managers, Leadership and the deal account lead can be invited', async () => {
    const { getIndex } = await import('@/db/repository');
    const { cardOf, share } = await import('@/services/proposals');
    const { proposal, deal } = await newProposal(manager);
    const leads = getIndex().snapshot.users.filter((u) => u.role === 'account_lead');
    const stranger = leads.find((u) => u.id !== deal.accountLeadId)!;
    expect(() => share(manager, proposal.id, [stranger.id])).toThrow(/cannot be asked/);
    expect(() => share(manager, proposal.id, [])).toThrow();
    const invitees = cardOf(manager, proposal.id).invitees.map((i) => i.id);
    expect(invitees).toContain(deal.accountLeadId);
    expect(invitees).not.toContain(stranger.id);
    expect(invitees).not.toContain(manager.userId);
  });

  it('nothing changes when one line can no longer be applied, and the reason says so', async () => {
    const { getIndex } = await import('@/db/repository');
    const { applyAssignment } = await import('@/db/store');
    const { apply, cardOf } = await import('@/services/proposals');
    const { proposal, plan } = await newProposal(manager);
    const lines = plan.plan.filter((l) => l.personId);
    const taken = lines[lines.length - 1];
    const role = getIndex().role.get(taken.roleId)!;
    const deal = getIndex().deal.get(role.dealId)!;
    const outsider = getIndex().snapshot.people.find((p) => p.id !== taken.personId && !lines.some((l) => l.personId === p.id))!;
    applyAssignment('test', { personId: outsider.id, dealRoleId: role.id, start: deal.start, end: deal.end, allocationPct: 10 });
    await expect(apply(manager, proposal.id, true)).rejects.toThrow(/already has somebody/);
    expect(cardOf(manager, proposal.id).status).toBe('draft');
    for (const l of lines.slice(0, -1)) expect((getIndex().assignmentsByRole.get(l.roleId) ?? []).length).toBe(0);
  });

  it('a person the viewer may not see shows as "A consultant"', async () => {
    const { getIndex } = await import('@/db/repository');
    const { cardOf, share } = await import('@/services/proposals');
    const { canSeePerson } = await import('@/services/rights');
    const { proposal, deal, plan } = await newProposal(manager);
    share(manager, proposal.id, [deal.accountLeadId]);
    const al = { userId: deal.accountLeadId, role: 'account_lead' as const };
    const card = cardOf(al, proposal.id);
    plan.plan.forEach((l, i) => {
      if (l.personId && !canSeePerson(getIndex(), al, l.personId)) expect(card.lines[i].person).toBe('A consultant');
    });
    expect(card.can.apply).toBe(false);
    expect(card.can.decide).toBe(true);
  });
});

describe('matching cards', () => {
  async function aDeck() {
    const { dealsToMatch, deckFor } = await import('@/services/matching');
    for (const d of dealsToMatch(manager)) {
      const deck = deckFor(manager, d.id);
      if (deck.roles.some((r) => r.candidates.length > 0)) return deck;
    }
    throw new Error('No deck to test with');
  }

  it('is for people who staff, and a card shows no cost, rate or deal value', async () => {
    const { dealsToMatch } = await import('@/services/matching');
    expect(() => dealsToMatch(lead)).toThrow(/staffing manager/);
    const deck = await aDeck();
    expect(JSON.stringify(deck)).not.toMatch(/dailyCost|dailyRate|valueUsd/);
    const people = new Set(deck.roles.flatMap((r) => r.candidates.map((c) => c.personId)));
    const { getIndex } = await import('@/db/repository');
    for (const id of people) expect(getIndex().person.get(id)?.locationId).toBe(manager.locationId);
  });

  it('keeps each answer with its reason, refuses a card that is not in the deck, and never changes staffing', async () => {
    const { recordAnswer } = await import('@/services/matching');
    const { listMatchDecisions } = await import('@/db/store');
    const { getIndex } = await import('@/db/repository');
    const deck = await aDeck();
    const role = deck.roles.find((r) => r.candidates.length > 0)!;
    const card = role.candidates[0];
    const before = getIndex().snapshot.assignments.length;
    recordAnswer(manager, { dealId: deck.dealId, roleId: role.roleId, personId: card.personId, decision: 'no_go', reason: 'skill' });
    const kept = listMatchDecisions()[0];
    expect(kept).toMatchObject({ roleId: role.roleId, personId: card.personId, decision: 'no_go', reason: 'skill', score: card.score });
    expect(() => recordAnswer(manager, { dealId: deck.dealId, roleId: role.roleId, personId: 'nobody', decision: 'go' })).toThrow(/not in the deck/);
    expect(() => recordAnswer(manager, { dealId: deck.dealId, roleId: role.roleId, personId: card.personId, decision: 'no_go', reason: 'because' })).toThrow(/reason/);
    expect(getIndex().snapshot.assignments.length).toBe(before);
  });

  it('the Go answers become a draft plan with its proposal; a person or role used twice is refused', async () => {
    const { planFromPicks } = await import('@/services/matching');
    const { cardOf } = await import('@/services/proposals');
    const deck = await aDeck();
    const role = deck.roles.find((r) => r.candidates.length > 0)!;
    const pick = { roleId: role.roleId, personId: role.candidates[0].personId };
    expect(() => planFromPicks(manager, deck.dealId, [])).toThrow();
    expect(() => planFromPicks(manager, deck.dealId, [pick, pick])).toThrow(/twice/);
    const card = cardOf(manager, planFromPicks(manager, deck.dealId, [pick]));
    expect(card.status).toBe('draft');
    expect(card.lines).toHaveLength(1);
    expect(card.can.apply).toBe(true);
  });
});
