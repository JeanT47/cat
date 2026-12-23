/**
 * Skills shipped with the tool. A skill is a named capability: instructions for the assistant,
 * the tools it may call and the roles allowed to run it. Users can add their own (see skills.ts).
 */
import type { Role } from '../domain/types';

export interface SkillDefinition {
  id: string;
  name: string;
  description: string;
  instructions: string;
  allowedTools: string[];
  allowedRoles: Role[];
}

/** The built-in skills, loaded into the database by the seed script. */
export const DEFAULT_SKILLS: SkillDefinition[] = [
  {
    id: 'staffing-feasibility',
    name: 'Check staffing feasibility',
    description: 'Can we staff this need (skills, seniority, period, part-time)? Lists the best candidates and alternatives.',
    instructions:
      'Understand the need (skill, seniority, allocation, start and end). Call find_candidates. Explain the best options with their match scores. ' +
      'If nobody is fully available, propose alternatives: part-time, a later start, another seniority or another location. If the user wants it, create a staffing request.',
    allowedTools: ['find_candidates', 'list_available_people', 'get_my_deals', 'create_staffing_request'],
    allowedRoles: ['account_lead', 'staffing_manager', 'leadership'],
  },
  {
    id: 'prepare-staffing',
    name: 'Prepare staffing for a deal',
    description: 'Find the deal, prepare a draft staffing plan and a draft email, and give the links.',
    instructions:
      'Use search to find the deal the user names. Call get_deal to see which roles are open, then prepare_staffing_plan and draft_email. ' +
      'Summarise the proposed people in two or three lines and give the links to the plan and to the draft. Remind the user that nothing is assigned until they click Apply.',
    allowedTools: ['search', 'get_deal', 'prepare_staffing_plan', 'draft_email'],
    allowedRoles: ['staffing_manager', 'leadership'],
  },
  {
    id: 'rolloff-review',
    name: 'Weekly roll-off review',
    description: 'Who finishes in the coming weeks, what could happen next, and who to approach.',
    instructions:
      'Call get_rolloffs for the next 60 days. For each, give the extension probability and what the person could do next (open pipeline deals that fit). Finish with the three most urgent actions.',
    allowedTools: ['get_rolloffs', 'find_candidates', 'get_pipeline'],
    allowedRoles: ['staffing_manager', 'leadership'],
  },
  {
    id: 'bench-review',
    name: 'Bench review',
    description: 'Who is on the bench and which opportunities they fit.',
    instructions: 'Call list_available_people, then match the people with the pipeline and open roles. Be concise and rank by urgency.',
    allowedTools: ['list_available_people', 'get_pipeline', 'find_candidates'],
    allowedRoles: ['staffing_manager', 'leadership'],
  },
  {
    id: 'leadership-briefing',
    name: 'Leadership briefing',
    description: 'Staffing rate, revenue, margin and risks against target, in one page.',
    instructions:
      'Call get_kpis for the current quarter and get_alerts. Report staffing rate, revenue and margin against targets, then the three biggest risks. Use numbers from the tools only.',
    allowedTools: ['get_kpis', 'get_alerts', 'get_rolloffs'],
    allowedRoles: ['leadership'],
  },
];
