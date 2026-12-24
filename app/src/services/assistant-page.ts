/** What the chat panel needs for a given role: runnable skills and example questions. */
import type { Viewer } from '@/domain/alerts/engine';
import type { Role } from '@/domain/types';
import { runnableSkills } from './skills';

const SUGGESTIONS: Record<Role, string[]> = {
  account_lead: ['Which of my deals have open roles?', 'Who is available for a senior RAG role in London?', 'Which of my contracts end soon?'],
  staffing_manager: ['Who rolls off in the next 60 days?', 'Which pipeline deals could use my bench?', 'Summarise my open alerts'],
  leadership: ['Give me this quarter in one page', 'Where are we below the staffing target?', 'What are the biggest risks right now?'],
};

/** Active skills the viewer may run, plus the role's example questions. */
export function assistantPageData(viewer: Viewer) {
  return {
    skills: runnableSkills(viewer).map((s) => ({ id: s.id, name: s.name })),
    suggestions: SUGGESTIONS[viewer.role],
  };
}
