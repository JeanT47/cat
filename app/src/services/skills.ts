/**
 * Skills: save, submit, review, retire. The rules are in `domain/skills.ts`; this file applies them to stored skills and records every step.
 * A skill never gets more than its owner has: its tools must be tools of the owner's role, and it always runs with the rights of whoever runs it.
 */
import { getIndex } from '@/db/repository';
import { getSkill, listSkillReviews, listSkills, saveSkill, setSkillStatus, type SkillReview, type StoredSkill } from '@/db/store';
import type { Viewer } from '@/domain/alerts/engine';
import { approverRole, canEdit, canReview, canRetire, canRun, canSee, canSubmit, screenInstructions, type SkillScope } from '@/domain/skills';
import { toolNames } from '@/llm/tools';

export interface SkillInput {
  id?: string;
  name: string;
  description: string;
  instructions: string;
  allowedTools: string[];
  allowedRoles: StoredSkill['allowedRoles'];
  scope: SkillScope;
}

const today = (): string => getIndex().snapshot.today;

/** A skill by id that the viewer may see, or an error. */
function visibleSkill(viewer: Viewer, id: string): StoredSkill {
  const skill = getSkill(id);
  if (!skill || !canSee(skill, viewer)) throw new Error('Unknown skill.');
  return skill;
}

/**
 * Saves a draft (new, or a change to the viewer's own skill). A change to a shared skill that was waiting or approved sends it back
 * to draft: what was approved is what runs. A personal skill that is active stays active.
 */
export function saveDraft(viewer: Viewer, input: SkillInput): StoredSkill {
  const existing = input.id ? getSkill(input.id) : undefined;
  if (input.id && !existing) throw new Error('Unknown skill.');
  if (existing && !canEdit(existing, viewer)) throw new Error(existing.owner === 'system' ? 'Built-in skills cannot be edited. Create your own copy.' : 'Only the owner can edit this skill.');

  const mine = toolNames(viewer.role);
  const tooMuch = input.allowedTools.filter((t) => !mine.includes(t));
  if (tooMuch.length) throw new Error(`Your role cannot give these tools: ${tooMuch.join(', ')}`);

  const keepsRunning = existing?.status === 'active' && existing.scope === 'personal' && input.scope === 'personal';
  const status = existing && !keepsRunning ? (existing.status === 'retired' ? 'retired' : 'draft') : existing?.status;
  const saved = saveSkill(viewer.userId, { ...input, status });
  if (existing && existing.status !== saved.status) setSkillStatus(viewer.userId, today(), saved.id, saved.status, 'submitted', 'Changed: needs a new review');
  return saved;
}

/** Sends the viewer's own skill to review (shared) or activates it at once (personal). */
export function submit(viewer: Viewer, id: string): StoredSkill {
  const skill = visibleSkill(viewer, id);
  if (!canSubmit(skill, viewer)) throw new Error('Only the owner can submit a draft or a retired skill.');
  if (skill.scope === 'personal') setSkillStatus(viewer.userId, today(), id, 'active', 'activated');
  else setSkillStatus(viewer.userId, today(), id, 'proposed', 'submitted');
  return getSkill(id) as StoredSkill;
}

/** Approves or rejects a skill that waits for review. A rejection needs a reason; it sends the skill back to draft. */
export function review(viewer: Viewer, id: string, decision: 'approve' | 'reject', note?: string): StoredSkill {
  const skill = visibleSkill(viewer, id);
  if (!canReview(skill, viewer)) throw new Error('You cannot review this skill: it is not waiting for review, it is yours, or it needs a higher role.');
  if (decision === 'reject') {
    if (!note?.trim()) throw new Error('Say why the skill is rejected, so its owner can fix it.');
    setSkillStatus(viewer.userId, today(), id, 'draft', 'rejected', note.trim());
  } else {
    setSkillStatus(viewer.userId, today(), id, 'active', 'approved', note?.trim() || undefined);
  }
  return getSkill(id) as StoredSkill;
}

/** Switches a skill off. */
export function retire(viewer: Viewer, id: string, note?: string): StoredSkill {
  const skill = visibleSkill(viewer, id);
  if (!canRetire(skill, viewer)) throw new Error('You cannot retire this skill.');
  setSkillStatus(viewer.userId, today(), id, 'retired', 'retired', note?.trim() || undefined);
  return getSkill(id) as StoredSkill;
}

export interface SkillCard extends StoredSkill {
  history: SkillReview[];
  /** Wording a reviewer should look at twice. */
  warnings: string[];
  can: { edit: boolean; submit: boolean; review: boolean; retire: boolean; run: boolean };
  /** Who has to approve it, as a role label. */
  approver?: string;
}

const APPROVER_LABEL = { leadership: 'Leadership', staffing_manager: 'a staffing manager or Leadership' } as const;

/** Everything the Skills page shows to this viewer: the skills they may see, with what they may do with each. */
export function skillCardsFor(viewer: Viewer): SkillCard[] {
  const reviews = listSkillReviews();
  return listSkills().filter((s) => canSee(s, viewer)).map((s) => {
    const approver = approverRole(s);
    return {
      ...s,
      history: reviews.filter((r) => r.skillId === s.id),
      warnings: screenInstructions(s.instructions),
      can: { edit: canEdit(s, viewer), submit: canSubmit(s, viewer), review: canReview(s, viewer), retire: canRetire(s, viewer), run: canRun(s, viewer) },
      approver: approver && APPROVER_LABEL[approver],
    };
  });
}

/** Skills the viewer can run now (what the assistant offers). */
export const runnableSkills = (viewer: Viewer): StoredSkill[] => listSkills().filter((s) => canRun(s, viewer));
