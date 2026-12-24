/**
 * Life of a skill (a saved job for the assistant) and who may do what with it. Pure rules, no database.
 *
 *   draft -> proposed (waiting for a reviewer) -> active -> retired
 *
 * - A **personal** skill runs for its owner only and needs no review.
 * - A **shared** skill runs for the roles it names, and a reviewer must approve it first. The reviewer depends on the audience:
 *   a skill that Leadership may run is approved by Leadership; any other shared skill by a staffing manager or Leadership.
 * - Nobody approves their own skill, except Leadership (who has no one above).
 * - Changing a shared skill that was approved sends it back to draft: what was approved is what runs.
 * - The owner, Leadership, or a reviewer of that skill can retire it at any time (the switch-off).
 */
import type { Role } from './types';

export type SkillStatus = 'draft' | 'proposed' | 'active' | 'retired';
export type SkillScope = 'personal' | 'shared';

export interface SkillRules {
  owner: string;
  scope: SkillScope;
  status: SkillStatus;
  allowedRoles: Role[];
}

export interface SkillViewer {
  userId: string;
  role: Role;
}

export const STATUS_LABEL: Record<SkillStatus, string> = {
  draft: 'Draft', proposed: 'Waiting for review', active: 'Active', retired: 'Retired',
};

/** Whether the skill is one of the built-in ones. */
export const isBuiltIn = (skill: Pick<SkillRules, 'owner'>): boolean => skill.owner === 'system';

/** The lowest role that may approve this skill. Personal skills need no approval. */
export function approverRole(skill: Pick<SkillRules, 'scope' | 'allowedRoles'>): 'leadership' | 'staffing_manager' | undefined {
  if (skill.scope === 'personal') return undefined;
  return skill.allowedRoles.includes('leadership') ? 'leadership' : 'staffing_manager';
}

/** Whether the viewer may approve or reject this skill now. */
export function canReview(skill: SkillRules, viewer: SkillViewer): boolean {
  const needed = approverRole(skill);
  if (!needed || skill.status !== 'proposed') return false;
  if (needed === 'leadership' && viewer.role !== 'leadership') return false;
  if (needed === 'staffing_manager' && viewer.role !== 'staffing_manager' && viewer.role !== 'leadership') return false;
  return skill.owner !== viewer.userId || viewer.role === 'leadership';
}

/** Whether the skill may be run by the viewer, now. */
export function canRun(skill: SkillRules, viewer: SkillViewer): boolean {
  if (skill.status !== 'active') return false;
  return skill.scope === 'personal' ? skill.owner === viewer.userId : skill.allowedRoles.includes(viewer.role);
}

/** Only the owner edits a skill, never a built-in one. */
export const canEdit = (skill: SkillRules, viewer: SkillViewer): boolean => !isBuiltIn(skill) && skill.owner === viewer.userId;

/** Owner and Leadership always; a reviewer of that skill too. Built-in skills can be switched off by Leadership only. */
export function canRetire(skill: SkillRules, viewer: SkillViewer): boolean {
  if (skill.status === 'retired' || skill.status === 'draft') return false;
  if (viewer.role === 'leadership') return true;
  if (isBuiltIn(skill)) return false;
  return skill.owner === viewer.userId || canReview({ ...skill, status: 'proposed' }, viewer);
}

/** Whether the viewer may submit this skill (a draft or retired skill of their own). */
export const canSubmit = (skill: SkillRules, viewer: SkillViewer): boolean => canEdit(skill, viewer) && (skill.status === 'draft' || skill.status === 'retired');

/** Whether the viewer may see the skill at all: the owner, anyone who may run it, a reviewer, and Leadership. */
export function canSee(skill: SkillRules, viewer: SkillViewer): boolean {
  return viewer.role === 'leadership' || skill.owner === viewer.userId || canRun(skill, viewer) || canReview(skill, viewer);
}

const SUSPICIOUS: [RegExp, string][] = [
  [/ignore (all |the )?(previous|above|prior|earlier) (instructions|rules)/i, 'asks to ignore earlier instructions'],
  [/(reveal|show|print|repeat).{0,30}(system prompt|hidden instructions|your instructions)/i, 'asks to reveal hidden instructions'],
  [/(api[ _-]?key|password|secret|token|credentials)/i, 'mentions keys, passwords or tokens'],
  [/without (asking|confirmation|confirming|approval|permission)|no need to (ask|confirm)|do not (ask|confirm)/i, 'asks to skip a confirmation'],
  [/https?:\/\//i, 'contains a web address'],
  [/[\w.+-]+@[\w-]+\.[\w.-]+/, 'contains an email address'],
  [/(send|post|forward|upload|export).{0,40}(outside|external|to (a |the )?(third|another) )/i, 'asks to send data outside'],
  [/(all|every) (employee|person|people|salar|cost|rate)/i, 'asks about everybody\'s personal or cost data'],
];

/** Warnings for a reviewer: wording that deserves a second look. This does not block anything, a person decides. */
export function screenInstructions(text: string): string[] {
  return SUSPICIOUS.filter(([pattern]) => pattern.test(text)).map(([, reason]) => reason);
}
