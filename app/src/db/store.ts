/**
 * Everything the application writes while it is used: requests, alert states, outbox, skills, plans, audit trail.
 * The reference dataset (people, deals...) is only changed through `applyAssignment`, always with an audit entry.
 */
import crypto from 'node:crypto';
import { db } from './client';
import { invalidateSnapshot } from './repository';
import type { RuleSetting } from '@/domain/alerts/engine';
import type { Alert } from '@/domain/alerts/types';
import type { Decision, ProposalStatus } from '@/domain/proposals';
import type { SkillScope, SkillStatus } from '@/domain/skills';
import type { AlertAsk, AlertCase, ArchiveReason, CaseStatus, ReplyProposal } from '@/domain/alerts/workflow';
import { RULES } from '@/domain/alerts/rules';
import type { EmbeddingKind } from '@/domain/semantic';
import type { Role } from '@/domain/types';

type Row = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

const newId = (prefix: string) => `${prefix}-${crypto.randomBytes(4).toString('hex')}`;
const now = () => new Date().toISOString();

/** Appends one entry to the audit trail (time, actor, action, entity, JSON detail). */
export function audit(actor: string, action: string, entity: string, detail: unknown): void {
  db().prepare('INSERT INTO audit_log (at, actor, action, entity, detail) VALUES (?,?,?,?,?)').run(now(), actor, action, entity, JSON.stringify(detail));
}

// ---------- alert rules and states ----------

/** Reads the saved on/off switch and thresholds of each alert rule, keyed by rule id. Rules never saved are absent. */
export function loadRuleSettings(): Record<string, RuleSetting> {
  const settings: Record<string, RuleSetting> = {};
  for (const row of db().prepare('SELECT * FROM alert_rules').all() as Row[]) {
    settings[row.id] = { enabled: row.enabled === 1, params: JSON.parse(row.params) };
  }
  return settings;
}

/** Saves a rule's enabled flag and thresholds (missing or non-numeric params fall back to the rule's defaults) and writes an audit entry. Throws on an unknown rule id. */
export function saveRuleSetting(actor: string, id: string, enabled: boolean, params: Record<string, number>): void {
  const rule = RULES.find((r) => r.id === id);
  if (!rule) throw new Error(`Unknown rule ${id}`);
  const clean: Record<string, number> = {};
  for (const key of Object.keys(rule.params)) clean[key] = Number.isFinite(params[key]) ? params[key] : rule.params[key];
  db().prepare('INSERT INTO alert_rules (id, enabled, params) VALUES (?,?,?) ON CONFLICT(id) DO UPDATE SET enabled = excluded.enabled, params = excluded.params')
    .run(id, enabled ? 1 : 0, JSON.stringify(clean));
  audit(actor, 'alert-rule.update', id, { enabled, params: clean });
}

/** Every alert case (shared by all users), keyed by alert key. Alerts with no case are new. */
export function loadAlertCases(): Record<string, AlertCase> {
  const cases: Record<string, AlertCase> = {};
  for (const r of db().prepare('SELECT * FROM alert_cases').all() as Row[]) {
    cases[r.alert_key] = {
      key: r.alert_key, status: r.status, ownerId: r.owner_id ?? undefined, note: r.note ?? undefined, snoozedUntil: r.snoozed_until ?? undefined,
      updatedAt: r.updated_at, updatedOn: r.updated_on, updatedBy: r.updated_by, archiveReason: r.archive_reason ?? undefined, alert: JSON.parse(r.alert_json),
    };
  }
  return cases;
}

/**
 * Sets the shared status of an alert (the alert is stored with it, to stay readable after its cause is gone).
 * The owner and the note stay as they were unless new ones are given. Always writes an audit entry.
 */
export function saveAlertCase(actor: string, alert: Alert, today: string, change: { status: CaseStatus; ownerId?: string; note?: string; snoozedUntil?: string; archiveReason?: ArchiveReason }): void {
  db().prepare(`INSERT INTO alert_cases (alert_key, status, owner_id, note, snoozed_until, updated_at, updated_on, updated_by, archive_reason, alert_json) VALUES (?,?,?,?,?,?,?,?,?,?)
    ON CONFLICT(alert_key) DO UPDATE SET status = excluded.status, owner_id = COALESCE(excluded.owner_id, owner_id),
      note = COALESCE(excluded.note, note), snoozed_until = excluded.snoozed_until, updated_at = excluded.updated_at, updated_on = excluded.updated_on,
      updated_by = excluded.updated_by, archive_reason = excluded.archive_reason, alert_json = excluded.alert_json`)
    .run(alert.key, change.status, change.ownerId ?? null, change.note ?? null, change.snoozedUntil ?? null, now(), today, actor, change.archiveReason ?? null, JSON.stringify(alert));
  audit(actor, `alert.${change.status}`, alert.key, { note: change.note, archiveReason: change.archiveReason });
}

/** Makes an alert new again: its case is removed (the audit trail keeps the history). */
export function clearAlertCase(actor: string, key: string): void {
  db().prepare('DELETE FROM alert_cases WHERE alert_key = ?').run(key);
  audit(actor, 'alert.reopen', key, {});
}

const toAsk = (r: Row): AlertAsk => ({
  id: r.id, alertKey: r.alert_key, askedBy: r.asked_by, askedAt: r.asked_at, askedOn: r.asked_on, recipientId: r.recipient_id, messageId: r.message_id,
  question: r.question, dueDate: r.due_date, replyText: r.reply_text ?? undefined, repliedAt: r.replied_at ?? undefined, repliedOn: r.replied_on ?? undefined,
  repliedBy: r.replied_by ?? undefined, proposal: r.proposal ? JSON.parse(r.proposal) : undefined,
});

/** All questions asked about alerts, oldest first. */
export function listAlertAsks(): AlertAsk[] {
  return (db().prepare('SELECT * FROM alert_asks ORDER BY asked_at, rowid').all() as Row[]).map(toAsk);
}

/** One question, or undefined. */
export function getAlertAsk(id: string): AlertAsk | undefined {
  const row = db().prepare('SELECT * FROM alert_asks WHERE id = ?').get(id) as Row | undefined;
  return row && toAsk(row);
}

/** Records a question that was sent (simulated or real) about an alert. */
export function createAlertAsk(actor: string, input: { alertKey: string; recipientId: string; messageId: string; question: string; today: string; dueDate: string }): AlertAsk {
  const id = newId('ask');
  db().prepare('INSERT INTO alert_asks (id, alert_key, asked_by, asked_at, asked_on, recipient_id, message_id, question, due_date) VALUES (?,?,?,?,?,?,?,?,?)')
    .run(id, input.alertKey, actor, now(), input.today, input.recipientId, input.messageId, input.question, input.dueDate);
  audit(actor, 'alert.ask', input.alertKey, { askId: id, recipient: input.recipientId });
  return getAlertAsk(id) as AlertAsk;
}

/** Stores the answer received to a question. */
export function saveAlertReply(actor: string, askId: string, text: string, today: string): void {
  db().prepare('UPDATE alert_asks SET reply_text = ?, replied_at = ?, replied_on = ?, replied_by = ? WHERE id = ?').run(text, now(), today, actor, askId);
  audit(actor, 'alert.reply', askId, {});
}

/** Stores what the model suggests to do with an answer. */
export function saveReplyProposal(askId: string, proposal: ReplyProposal): void {
  db().prepare('UPDATE alert_asks SET proposal = ? WHERE id = ?').run(JSON.stringify(proposal), askId);
}

export interface ActionLogEntry {
  id: string;
  alertKey: string;
  proposalId: string;
  connectorId: string;
  tool: string;
  args: Record<string, unknown>;
  summary: string;
  decidedBy: string;
  decidedAt: string;
  /** Day in the app's calendar. */
  decidedOn: string;
  status: 'running' | 'done' | 'failed' | 'rejected';
  result?: string;
  error?: string;
}

const toActionLog = (r: Row): ActionLogEntry => ({
  id: r.id, alertKey: r.alert_key, proposalId: r.proposal_id, connectorId: r.connector_id, tool: r.tool, args: JSON.parse(r.args), summary: r.summary,
  decidedBy: r.decided_by, decidedAt: r.decided_at, decidedOn: r.decided_on, status: r.status, result: r.result ?? undefined, error: r.error ?? undefined,
});

/** The decisions taken on alert actions, oldest first; for one alert, or all. */
export function listActionLog(alertKey?: string): ActionLogEntry[] {
  const rows = alertKey
    ? db().prepare('SELECT * FROM action_log WHERE alert_key = ? ORDER BY decided_at, rowid').all(alertKey)
    : db().prepare('SELECT * FROM action_log ORDER BY decided_at, rowid').all();
  return (rows as Row[]).map(toActionLog);
}

/** Records a decision on a proposed action. Always writes an audit entry. */
export function logAction(actor: string, today: string, input: Omit<ActionLogEntry, 'id' | 'decidedBy' | 'decidedAt' | 'decidedOn'>): string {
  const id = newId('act');
  db().prepare('INSERT INTO action_log (id, alert_key, proposal_id, connector_id, tool, args, summary, decided_by, decided_at, decided_on, status, result, error) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)')
    .run(id, input.alertKey, input.proposalId, input.connectorId, input.tool, JSON.stringify(input.args), input.summary, actor, now(), today, input.status, input.result ?? null, input.error ?? null);
  audit(actor, `alert.action.${input.status}`, input.alertKey, { actionId: id, connector: input.connectorId, tool: input.tool, summary: input.summary });
  return id;
}

/** Sets the outcome of an action that was running. */
export function finishAction(actor: string, id: string, outcome: { status: 'done' | 'failed'; result?: string; error?: string }): void {
  db().prepare('UPDATE action_log SET status = ?, result = ?, error = ? WHERE id = ?').run(outcome.status, outcome.result ?? null, outcome.error ?? null, id);
  const entry = db().prepare('SELECT alert_key FROM action_log WHERE id = ?').get(id) as Row;
  audit(actor, `alert.action.${outcome.status}`, entry.alert_key, { actionId: id, error: outcome.error });
}

// ---------- staffing requests ----------

export interface StaffingRequest {
  id: string;
  createdAt: string;
  requestedBy: string;
  dealId?: string;
  description: string;
  skillId?: string;
  seniority?: string;
  allocationPct: number;
  start: string;
  end: string;
  locationId: string;
  status: 'open' | 'accepted' | 'refused';
  decidedBy?: string;
  decisionNote?: string;
  /** A specific person asked for. */
  personId?: string;
  /** Somebody already on the deal who should be replaced. */
  replacesPersonId?: string;
}

const toRequest = (r: Row): StaffingRequest => ({
  id: r.id, createdAt: r.created_at, requestedBy: r.requested_by, dealId: r.deal_id ?? undefined, description: r.description,
  skillId: r.skill_id ?? undefined, seniority: r.seniority ?? undefined, allocationPct: r.allocation_pct, start: r.start, end: r.end,
  locationId: r.location_id, status: r.status, decidedBy: r.decided_by ?? undefined, decisionNote: r.decision_note ?? undefined,
  personId: r.person_id ?? undefined, replacesPersonId: r.replaces_person_id ?? undefined,
});

/** All staffing requests, newest first. */
export function listRequests(): StaffingRequest[] {
  return (db().prepare('SELECT * FROM staffing_requests ORDER BY created_at DESC').all() as Row[]).map(toRequest);
}

/** Creates a staffing request with status "open" and writes an audit entry. */
export function createRequest(requestedBy: string, input: Omit<StaffingRequest, 'id' | 'createdAt' | 'requestedBy' | 'status'>): StaffingRequest {
  const id = newId('req');
  db().prepare('INSERT INTO staffing_requests (id, created_at, requested_by, deal_id, description, skill_id, seniority, allocation_pct, start, end, location_id, person_id, replaces_person_id) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)')
    .run(id, now(), requestedBy, input.dealId ?? null, input.description, input.skillId ?? null, input.seniority ?? null, input.allocationPct, input.start, input.end, input.locationId, input.personId ?? null, input.replacesPersonId ?? null);
  audit(requestedBy, 'request.create', id, input);
  return toRequest(db().prepare('SELECT * FROM staffing_requests WHERE id = ?').get(id) as Row);
}

/** Records the accept or refuse decision on a request, with the decider and a note, and writes an audit entry. Rights are checked by the caller. */
export function decideRequest(actor: string, id: string, status: 'accepted' | 'refused', note: string): void {
  db().prepare('UPDATE staffing_requests SET status = ?, decided_by = ?, decision_note = ? WHERE id = ?').run(status, actor, note, id);
  audit(actor, `request.${status}`, id, { note });
}

// ---------- outbox (emails) ----------

export interface OutboxMessage {
  id: string;
  createdAt: string;
  createdBy: string;
  to: string;
  subject: string;
  body: string;
  status: 'draft' | 'simulated' | 'sent' | 'failed';
  error?: string;
}

const toMessage = (r: Row): OutboxMessage => ({
  id: r.id, createdAt: r.created_at, createdBy: r.created_by, to: r.to_label, subject: r.subject, body: r.body, status: r.status, error: r.error ?? undefined,
});

/** All outbox messages, newest first. */
export function listOutbox(): OutboxMessage[] {
  return (db().prepare('SELECT * FROM outbox ORDER BY created_at DESC').all() as Row[]).map(toMessage);
}

/** One outbox message by id, or undefined. */
export function getMessage(id: string): OutboxMessage | undefined {
  const row = db().prepare('SELECT * FROM outbox WHERE id = ?').get(id) as Row | undefined;
  return row && toMessage(row);
}

/** Stores an email as a draft in the outbox (nothing is sent) and writes an audit entry. */
export function saveDraft(actor: string, to: string, subject: string, body: string): OutboxMessage {
  const id = newId('msg');
  db().prepare('INSERT INTO outbox VALUES (?,?,?,?,?,?,?,NULL)').run(id, now(), actor, to, subject, body, 'draft');
  audit(actor, 'email.draft', id, { to, subject });
  return getMessage(id) as OutboxMessage;
}

/** Updates an outbox message's status and error text (no audit entry; the caller records the send). */
export function setMessageStatus(id: string, status: OutboxMessage['status'], error?: string): void {
  db().prepare('UPDATE outbox SET status = ?, error = ? WHERE id = ?').run(status, error ?? null, id);
}

// ---------- LLM skills ----------

export interface StoredSkill {
  id: string;
  name: string;
  description: string;
  instructions: string;
  allowedTools: string[];
  allowedRoles: Role[];
  owner: string;
  version: number;
  status: SkillStatus;
  scope: SkillScope;
}

/** Skills saved before the review cycle have the status "published": they are active. */
const toSkill = (r: Row): StoredSkill => ({
  id: r.id, name: r.name, description: r.description, instructions: r.instructions, allowedTools: JSON.parse(r.allowed_tools),
  allowedRoles: JSON.parse(r.allowed_roles), owner: r.owner, version: r.version, status: r.status === 'published' ? 'active' : r.status, scope: r.scope ?? 'shared',
});

/** All LLM skills, system skills first, then by name. */
export const listSkills =(): StoredSkill[] => (db().prepare('SELECT * FROM llm_skills ORDER BY owner = \'system\' DESC, name').all() as Row[]).map(toSkill);

/** One LLM skill by id, or undefined. */
export function getSkill(id: string): StoredSkill | undefined {
  const row = db().prepare('SELECT * FROM llm_skills WHERE id = ?').get(id) as Row | undefined;
  return row && toSkill(row);
}

/**
 * Creates a skill as a draft, or updates an existing one by id (version +1, original owner kept), and writes an audit entry.
 * The status is not set here: it only moves through `setSkillStatus`, so a review cannot be skipped by saving.
 * `status` is given only to put an edited skill back in the state the review rules ask for.
 */
export function saveSkill(actor: string, skill: Omit<StoredSkill, 'id' | 'version' | 'owner' | 'status'> & { id?: string; status?: SkillStatus }): StoredSkill {
  const existing = skill.id ? getSkill(skill.id) : undefined;
  const id = existing?.id ?? newId('skill');
  const version = existing ? existing.version + 1 : 1;
  db().prepare('INSERT INTO llm_skills (id, name, description, instructions, allowed_tools, allowed_roles, owner, version, status, scope) VALUES (?,?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET name = excluded.name, description = excluded.description, instructions = excluded.instructions, allowed_tools = excluded.allowed_tools, allowed_roles = excluded.allowed_roles, version = excluded.version, status = excluded.status, scope = excluded.scope')
    .run(id, skill.name, skill.description, skill.instructions, JSON.stringify(skill.allowedTools), JSON.stringify(skill.allowedRoles), existing?.owner ?? actor, version, skill.status ?? existing?.status ?? 'draft', skill.scope);
  audit(actor, existing ? 'skill.update' : 'skill.create', id, { name: skill.name, version });
  return getSkill(id) as StoredSkill;
}

/** Moves a skill to another status and records why in its review history. The caller has checked the rights. */
export function setSkillStatus(actor: string, today: string, skillId: string, status: SkillStatus, action: SkillReview['action'], note?: string): void {
  const skill = getSkill(skillId) as StoredSkill;
  db().prepare('UPDATE llm_skills SET status = ? WHERE id = ?').run(status, skillId);
  db().prepare('INSERT INTO skill_reviews (id, skill_id, version, action, actor, note, at, on_day) VALUES (?,?,?,?,?,?,?,?)')
    .run(newId('rev'), skillId, skill.version, action, actor, note ?? null, now(), today);
  audit(actor, `skill.${action}`, skillId, { version: skill.version, note });
}

export interface SkillReview {
  id: string;
  skillId: string;
  version: number;
  action: 'submitted' | 'activated' | 'approved' | 'rejected' | 'retired';
  actor: string;
  note?: string;
  /** Day in the app's calendar. */
  onDay: string;
}

/** The review history of every skill, oldest first. */
export function listSkillReviews(): SkillReview[] {
  return (db().prepare('SELECT * FROM skill_reviews ORDER BY at, rowid').all() as Row[]).map((r) => ({
    id: r.id, skillId: r.skill_id, version: r.version, action: r.action, actor: r.actor, note: r.note ?? undefined, onDay: r.on_day,
  }));
}

// ---------- staffing plans and proposed changes ----------

export interface StaffingPlan {
  id: string;
  createdAt: string;
  createdBy: string;
  dealId: string;
  plan: { roleId: string; personId?: string; matchScore?: number; note?: string }[];
  status: 'draft' | 'applied' | 'discarded';
}

/** Stores a staffing plan for a deal with status "draft" and writes an audit entry. Does not change any assignment. */
export function savePlan(actor: string, dealId: string, plan: StaffingPlan['plan']): StaffingPlan {
  const id = newId('plan');
  db().prepare('INSERT INTO staffing_plans VALUES (?,?,?,?,?,?)').run(id, now(), actor, dealId, JSON.stringify(plan), 'draft');
  audit(actor, 'plan.create', id, { dealId });
  return getPlan(id) as StaffingPlan;
}

/** One staffing plan by id, or undefined. */
export function getPlan(id: string): StaffingPlan | undefined {
  const r = db().prepare('SELECT * FROM staffing_plans WHERE id = ?').get(id) as Row | undefined;
  return r && { id: r.id, createdAt: r.created_at, createdBy: r.created_by, dealId: r.deal_id, plan: JSON.parse(r.plan), status: r.status };
}

/** Sets a plan's status (draft, applied or discarded). Writes no audit entry itself. */
export function setPlanStatus(id: string, status: StaffingPlan['status']): void {
  db().prepare('UPDATE staffing_plans SET status = ? WHERE id = ?').run(status, id);
}

/**
 * Writes one assignment into the reference data: the single place where staffing is changed.
 * The caller has already checked rights and obtained a confirmation (propose -> confirm -> apply).
 */
export function applyAssignment(actor: string, input: { personId: string; dealRoleId: string; start: string; end: string; allocationPct: number }): string {
  const id = newId('a');
  db().prepare('INSERT INTO assignments VALUES (?,?,?,?,?,?)').run(id, input.personId, input.dealRoleId, input.start, input.end, input.allocationPct);
  audit(actor, 'assignment.apply', id, input);
  invalidateSnapshot();
  return id;
}

/** Moves the end date of a deal (a client confirmed an extension). Same rule as `applyAssignment`: confirmed by a human first. */
export function extendDeal(actor: string, dealId: string, newEnd: string): void {
  db().prepare('UPDATE deals SET end = ? WHERE id = ?').run(newEnd, dealId);
  audit(actor, 'deal.extend', dealId, { newEnd });
  invalidateSnapshot();
}

/** Fields of a deal that a meeting or an email can change. */
export interface DealChanges {
  status?: string;
  probability?: number;
  start?: string;
  end?: string;
}

/** Changes status, signing probability or dates of a deal (a human accepted the proposal first). Writes an audit entry and refreshes the cache. */
export function updateDeal(actor: string, dealId: string, changes: DealChanges): void {
  const columns = { status: 'status', probability: 'probability', start: 'start', end: 'end' } as const;
  for (const key of Object.keys(changes) as (keyof DealChanges)[]) {
    if (changes[key] === undefined) continue;
    db().prepare(`UPDATE deals SET ${columns[key]} = ? WHERE id = ?`).run(changes[key], dealId);
  }
  audit(actor, 'deal.update', dealId, changes);
  invalidateSnapshot();
}

/** Records an absence (leave, training...) of a person, after a human accepted it. Writes an audit entry and refreshes the cache. */
export function addAbsence(actor: string, input: { personId: string; start: string; end: string; type: string }): void {
  const id = newId('abs');
  db().prepare('INSERT INTO absences VALUES (?,?,?,?,?)').run(id, input.personId, input.start, input.end, input.type);
  audit(actor, 'absence.add', id, input);
  invalidateSnapshot();
}

export interface ProposedChange {
  id: string;
  createdAt: string;
  sourceKind: string;
  sourceText: string;
  extracted: Record<string, unknown>;
  status: 'pending' | 'accepted' | 'rejected';
}

/** Stores a change extracted from an email or transcript as "pending". Nothing is applied until a human accepts it. */
export function saveProposedChange(sourceKind: string, sourceText: string, extracted: Record<string, unknown>): ProposedChange {
  const id = newId('chg');
  db().prepare('INSERT INTO proposed_changes (id, created_at, source_kind, source_text, extracted) VALUES (?,?,?,?,?)').run(id, now(), sourceKind, sourceText, JSON.stringify(extracted));
  return listProposedChanges().find((c) => c.id === id) as ProposedChange;
}

/** All proposed changes, newest first, whatever their status. */
export function listProposedChanges(): ProposedChange[] {
  return (db().prepare('SELECT * FROM proposed_changes ORDER BY created_at DESC').all() as Row[]).map((r) => ({
    id: r.id, createdAt: r.created_at, sourceKind: r.source_kind, sourceText: r.source_text, extracted: JSON.parse(r.extracted), status: r.status,
  }));
}

/** Marks a proposed change accepted or rejected, records who decided, and writes an audit entry. Does not apply the change itself. */
export function setProposedChangeStatus(actor: string, id: string, status: 'accepted' | 'rejected'): void {
  db().prepare('UPDATE proposed_changes SET status = ?, decided_by = ? WHERE id = ?').run(status, actor, id);
  audit(actor, `change.${status}`, id, {});
}

/** The most recent audit entries (default 50), newest first. */
export function listAudit(limit = 50): { at: string; actor: string; action: string; entity: string; detail: string }[] {
  return db().prepare('SELECT at, actor, action, entity, detail FROM audit_log ORDER BY id DESC LIMIT ?').all(limit) as never;
}

// ---------- Slack-style messages ----------

export interface SlackMessage {
  id: string;
  createdAt: string;
  createdBy: string;
  /** "#new-deals" for a channel, "@Name" for a direct message. */
  channel: string;
  text: string;
  dealId?: string;
  /** Page of the app the message points to. */
  link?: string;
  status: 'draft' | 'simulated' | 'posted' | 'failed';
  error?: string;
}

const toSlack = (r: Row): SlackMessage => ({
  id: r.id, createdAt: r.created_at, createdBy: r.created_by, channel: r.channel, text: r.text,
  dealId: r.deal_id ?? undefined, link: r.link ?? undefined, status: r.status, error: r.error ?? undefined,
});

/** All Slack-style messages, newest first. */
export function listSlack(): SlackMessage[] {
  return (db().prepare('SELECT * FROM slack_messages ORDER BY created_at DESC, rowid DESC').all() as Row[]).map(toSlack);
}

/** One Slack-style message, or undefined. */
export function getSlack(id: string): SlackMessage | undefined {
  const row = db().prepare('SELECT * FROM slack_messages WHERE id = ?').get(id) as Row | undefined;
  return row && toSlack(row);
}

/** Saves a message as a draft: nothing is posted anywhere until a person confirms it. */
export function saveSlackDraft(actor: string, input: { channel: string; text: string; dealId?: string; link?: string }): SlackMessage {
  const id = newId('slk');
  db().prepare('INSERT INTO slack_messages (id, created_at, created_by, channel, text, deal_id, link) VALUES (?,?,?,?,?,?,?)')
    .run(id, now(), actor, input.channel, input.text, input.dealId ?? null, input.link ?? null);
  audit(actor, 'slack.draft', id, { channel: input.channel });
  return getSlack(id) as SlackMessage;
}

/** Sets the status of a message (simulated, posted or failed) and writes an audit entry. */
export function setSlackStatus(actor: string, id: string, status: SlackMessage['status'], error?: string): void {
  db().prepare('UPDATE slack_messages SET status = ?, error = ? WHERE id = ?').run(status, error ?? null, id);
  audit(actor, `slack.${status}`, id, error ? { error } : {});
}

// ---------- search by meaning: stored vectors ----------

export interface StoredVector {
  kind: EmbeddingKind;
  itemId: string;
  model: string;
  textHash: string;
  vector: ArrayLike<number>;
}

const toBlob = (vector: ArrayLike<number>): Buffer => Buffer.from(Float32Array.from(vector).buffer);
// A copy: the buffer returned by SQLite is not always aligned on 4 bytes. Float32 is 4 times lighter than a JS array of numbers.
const fromBlob = (blob: Buffer): Float32Array => new Float32Array(blob.buffer.slice(blob.byteOffset, blob.byteOffset + blob.byteLength));

/** What is stored about each vector, without the vector itself: enough to know which texts are up to date, and much faster to read. */
export function loadVectorHeads(): Omit<StoredVector, 'vector'>[] {
  return (db().prepare('SELECT kind, item_id, model, text_hash FROM embeddings').all() as Row[])
    .map((r) => ({ kind: r.kind, itemId: r.item_id, model: r.model, textHash: r.text_hash }));
}

/** All stored vectors of one kind (profiles, roles or missions). */
export function loadVectors(kind: EmbeddingKind): StoredVector[] {
  return (db().prepare('SELECT * FROM embeddings WHERE kind = ?').all(kind) as Row[])
    .map((r) => ({ kind, itemId: r.item_id, model: r.model, textHash: r.text_hash, vector: fromBlob(r.vector) }));
}

/** Saves or replaces vectors in one transaction. The caller writes the audit entry for the whole batch. */
export function saveVectors(rows: StoredVector[]): void {
  const insert = db().prepare('INSERT OR REPLACE INTO embeddings (kind, item_id, model, text_hash, vector, updated_at) VALUES (?,?,?,?,?,?)');
  db().transaction(() => { for (const r of rows) insert.run(r.kind, r.itemId, r.model, r.textHash, toBlob(r.vector), now()); })();
}

/** Removes vectors of items that do not exist any more. */
export function deleteVectors(kind: EmbeddingKind, itemIds: string[]): void {
  const remove = db().prepare('DELETE FROM embeddings WHERE kind = ? AND item_id = ?');
  db().transaction(() => { for (const id of itemIds) remove.run(kind, id); })();
}

/** Changes whenever vectors are saved or removed, by this process or another one. Used to know when a cache is out of date. */
export function embeddingStamp(): string {
  const row = db().prepare('SELECT COUNT(*) AS n, COALESCE(MAX(updated_at), \'\') AS last FROM embeddings').get() as Row;
  return `${row.n}:${row.last}`;
}


// ---------- shared staffing proposals ----------

export interface StoredProposal {
  id: string;
  planId: string;
  dealId: string;
  createdBy: string;
  createdOn: string;
  status: ProposalStatus;
}

export interface ProposalReview {
  reviewer: string;
  decision: Decision;
  comment?: string;
  decidedOn?: string;
}

export interface ProposalComment {
  id: string;
  author: string;
  text: string;
  onDay: string;
}

const toProposal = (r: Row): StoredProposal => ({ id: r.id, planId: r.plan_id, dealId: r.deal_id, createdBy: r.created_by, createdOn: r.created_on, status: r.status });

/** Creates the proposal of a staffing plan, in "draft". `today` is the day in the app's own calendar. */
export function createProposal(actor: string, today: string, planId: string, dealId: string): StoredProposal {
  const id = newId('prop');
  db().prepare('INSERT INTO proposals VALUES (?,?,?,?,?,?,?,?)').run(id, planId, dealId, actor, now(), today, 'draft', today);
  audit(actor, 'proposal.create', id, { planId, dealId });
  return getProposal(id) as StoredProposal;
}

/** One proposal by id, or undefined. */
export function getProposal(id: string): StoredProposal | undefined {
  const r = db().prepare('SELECT * FROM proposals WHERE id = ?').get(id) as Row | undefined;
  return r && toProposal(r);
}

/** All proposals, newest first. */
export function listProposals(): StoredProposal[] {
  return (db().prepare('SELECT * FROM proposals ORDER BY created_at DESC, rowid DESC').all() as Row[]).map(toProposal);
}

/** The proposal already made for a plan, if any (a plan has at most one). */
export function proposalOfPlan(planId: string): StoredProposal | undefined {
  const r = db().prepare('SELECT * FROM proposals WHERE plan_id = ?').get(planId) as Row | undefined;
  return r && toProposal(r);
}

/** Moves a proposal to a new status and writes an audit entry. */
export function setProposalStatus(actor: string, today: string, id: string, status: ProposalStatus, action: string, detail: unknown = {}): void {
  db().prepare('UPDATE proposals SET status = ?, updated_on = ? WHERE id = ?').run(status, today, id);
  audit(actor, `proposal.${action}`, id, detail);
}

/** The answers asked from the invited people. */
export function listReviews(proposalId: string): ProposalReview[] {
  return (db().prepare('SELECT * FROM proposal_reviews WHERE proposal_id = ? ORDER BY rowid').all(proposalId) as Row[])
    .map((r) => ({ reviewer: r.reviewer, decision: r.decision, comment: r.comment ?? undefined, decidedOn: r.decided_on ?? undefined }));
}

/** Replaces the invited people (everybody back to "pending"), for a first share or a new share after a refusal. */
export function replaceReviews(proposalId: string, reviewers: string[]): void {
  const conn = db();
  conn.transaction(() => {
    conn.prepare('DELETE FROM proposal_reviews WHERE proposal_id = ?').run(proposalId);
    for (const reviewer of reviewers) conn.prepare('INSERT INTO proposal_reviews (proposal_id, reviewer, decision) VALUES (?,?,?)').run(proposalId, reviewer, 'pending');
  })();
}

/** Records one invited person's answer. */
export function saveReviewDecision(actor: string, today: string, proposalId: string, decision: Exclude<Decision, 'pending'>, comment?: string): void {
  db().prepare('UPDATE proposal_reviews SET decision = ?, comment = ?, decided_on = ? WHERE proposal_id = ? AND reviewer = ?').run(decision, comment ?? null, today, proposalId, actor);
  audit(actor, `proposal.${decision}`, proposalId, { comment });
}

export function listProposalComments(proposalId: string): ProposalComment[] {
  return (db().prepare('SELECT * FROM proposal_comments WHERE proposal_id = ? ORDER BY at, rowid').all(proposalId) as Row[])
    .map((r) => ({ id: r.id, author: r.author, text: r.text, onDay: r.on_day }));
}

export function addProposalComment(actor: string, today: string, proposalId: string, text: string): void {
  db().prepare('INSERT INTO proposal_comments VALUES (?,?,?,?,?,?)').run(newId('pc'), proposalId, actor, text, now(), today);
  audit(actor, 'proposal.comment', proposalId, {});
}


// ---------- matching cards: go / no go answers ----------

export interface MatchDecision {
  id: string;
  dealId: string;
  roleId: string;
  personId: string;
  decision: 'go' | 'no_go';
  reason?: string;
  score?: number;
  decidedBy: string;
  decidedOn: string;
}

/** Keeps one go / no go answer (with the reason of a no go and the score the card showed). */
export function saveMatchDecision(actor: string, today: string, input: Omit<MatchDecision, 'id' | 'decidedBy' | 'decidedOn'>): void {
  const id = newId('md');
  db().prepare('INSERT INTO match_decisions VALUES (?,?,?,?,?,?,?,?,?,?)')
    .run(id, input.dealId, input.roleId, input.personId, input.decision, input.reason ?? null, input.score ?? null, actor, now(), today);
  audit(actor, `match.${input.decision}`, input.roleId, { personId: input.personId, reason: input.reason });
}

/** All answers, newest first (the memory later used to suggest rule changes). */
export function listMatchDecisions(): MatchDecision[] {
  return (db().prepare('SELECT * FROM match_decisions ORDER BY decided_at DESC, rowid DESC').all() as Row[]).map((r) => ({
    id: r.id, dealId: r.deal_id, roleId: r.role_id, personId: r.person_id, decision: r.decision, reason: r.reason ?? undefined,
    score: r.score ?? undefined, decidedBy: r.decided_by, decidedOn: r.decided_on,
  }));
}
