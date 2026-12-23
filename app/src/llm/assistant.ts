/**
 * The assistant loop: build the instructions for the caller's role (and the chosen skill), let the model call tools,
 * run them with the caller's rights, repeat until the model answers.
 * A skill can only narrow what the caller may do: tools = skill tools ∩ tools of the caller's role.
 */
import { getIndex } from '@/db/repository';
import { getSkill } from '@/db/store';
import type { Viewer } from '@/domain/alerts/engine';
import type { Role } from '@/domain/types';
import { mistralModel, type ChatMessage, type ChatModel } from './mistral';
import { runTool, toolsFor } from './tools';

const MAX_ROUNDS = 5;

const PERSONA: Record<Role, string> = {
  account_lead:
    'You help an Account lead. They care about their own clients, the people who could be staffed on their deals and when. ' +
    'You never see cost, margin or other leads\' deals.',
  staffing_manager:
    'You help a Staffing manager who allocates the people of one location. They care about who is free, who rolls off, ' +
    'which signed deals need people and which pipeline deals are coming. You never see deal values, cost or margin.',
  leadership:
    'You help a member of Leadership. They want numbers first: staffing rate, revenue, margin against targets, then the risks.',
};

export interface TraceStep {
  tool: string;
  arguments: Record<string, unknown>;
}

export interface AssistantReply {
  text: string;
  trace: TraceStep[];
}

function systemPrompt(viewer: Viewer, skillId?: string): string {
  const ix = getIndex();
  const user = ix.snapshot.users.find((u) => u.id === viewer.userId);
  const parts = [
    `You are the assistant of Cat's-Eye, a staffing tool for Forward Deployed Engineers. Today is ${ix.snapshot.today}. All data is synthetic.`,
    PERSONA[viewer.role],
    `You are talking to ${user?.name ?? viewer.userId}.`,
    'Rules: answer in English, briefly, with plain words. Use only numbers returned by tools; if a tool does not give it, say you do not know. ' +
      'Never invent people, deals or figures. You cannot change staffing yourself: you prepare plans, drafts and proposals, and the user confirms them on the page you link. ' +
      'Whenever you mention a deal, person, plan, draft or page, write it as a link in the form [name](/path) using the `link` returned by the tools (for example [Falabella: Document extraction](/deals/d001)). Never invent a path. ' +
      'To act, prefer calling prepare_staffing_plan, draft_email or create_staffing_request, then give the link. Use search first when the user names something and you need its id.',
  ];
  const skill = skillId ? getSkill(skillId) : undefined;
  if (skill) parts.push(`Skill "${skill.name}": ${skill.instructions}`);
  return parts.join('\n\n');
}

/** Throws a readable error when the skill is not allowed for this role. */
function toolsAllowed(viewer: Viewer, skillId?: string) {
  const roleTools = toolsFor(viewer.role);
  if (!skillId) return roleTools;
  const skill = getSkill(skillId);
  if (!skill) throw new Error('Unknown skill');
  if (skill.status !== 'published') throw new Error('This skill is not published.');
  if (!skill.allowedRoles.includes(viewer.role)) throw new Error('Your role is not allowed to run this skill.');
  return roleTools.filter((t) => skill.allowedTools.includes(t.name));
}

/**
 * Runs one chat turn: sends the history to the model with the tools allowed for the viewer (and the skill, if any),
 * runs the tools it calls with the viewer's rights, and loops up to 5 rounds. Throws if the skill is unknown, unpublished or not allowed for the role.
 */
export async function ask(viewer: Viewer, history: { role: 'user' | 'assistant'; content: string }[], skillId?: string, model: ChatModel = mistralModel()): Promise<AssistantReply> {
  const tools = toolsAllowed(viewer, skillId);
  const messages: ChatMessage[] = [{ role: 'system', content: systemPrompt(viewer, skillId) }, ...history];
  const trace: TraceStep[] = [];

  for (let round = 0; round < MAX_ROUNDS; round++) {
    const reply = await model.complete(messages, tools);
    if (reply.toolCalls.length === 0) return { text: reply.content, trace };
    messages.push({ role: 'assistant', content: reply.content, toolCalls: reply.toolCalls });
    for (const call of reply.toolCalls) {
      trace.push({ tool: call.name, arguments: call.arguments });
      const allowed = tools.some((t) => t.name === call.name);
      const result = allowed ? await runTool(call.name, call.arguments, viewer) : { error: `${call.name} is not available for this request.` };
      messages.push({ role: 'tool', toolCallId: call.id, name: call.name, content: JSON.stringify(result) });
    }
  }
  return { text: 'I could not finish this in a reasonable number of steps. Please narrow the question.', trace };
}
