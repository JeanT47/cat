/** What the chat panel needs for a given role: runnable skills and example questions. */
import { listSkills } from '@/db/store';
import type { Role } from '@/domain/types';

const SUGGESTIONS: Record<Role, string[]> = {
  account_lead: ['Which of my deals have open roles?', 'Who is available for a senior RAG role in London?', 'Which of my contracts end soon?'],
  staffing_manager: ['Who rolls off in the next 60 days?', 'Which pipeline deals could use my bench?', 'Summarise my open alerts'],
  leadership: ['Give me this quarter in one page', 'Where are we below the staffing target?', 'What are the biggest risks right now?'],
};

/** Published skills allowed for the role, plus the role's example questions. */
export function assistantPageData(role: Role) {
  return {
    skills: listSkills().filter((s) => s.status === 'published' && s.allowedRoles.includes(role)).map((s) => ({ id: s.id, name: s.name })),
    suggestions: SUGGESTIONS[role],
  };
}
