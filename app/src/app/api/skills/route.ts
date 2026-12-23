/**
 * Create or update a skill. Rights come from the caller's role: nobody can give a skill a tool
 * that their own role does not have, and a skill only ever runs with the rights of whoever runs it.
 */
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getSkill, saveSkill } from '@/db/store';
import { toolNames } from '@/llm/tools';
import { getViewer } from '@/lib/session';

const Input = z.object({
  id: z.string().optional(),
  name: z.string().min(3),
  description: z.string().min(3),
  instructions: z.string().min(10),
  allowedTools: z.array(z.string()),
  allowedRoles: z.array(z.enum(['account_lead', 'staffing_manager', 'leadership'])).min(1),
  status: z.enum(['draft', 'published']),
});

/**
 * Any signed-in user. Body: `{ id?, name, description, instructions, allowedTools, allowedRoles, status }` (`id` updates an existing skill).
 * Returns the saved skill. 400 for invalid input; 403 for a built-in skill, for a skill owned by someone else (unless Leadership),
 * or for tools the caller's own role does not have.
 */
export async function POST(request: Request) {
  const viewer = await getViewer();
  const parsed = Input.safeParse(await request.json());
  if (!parsed.success) return NextResponse.json({ error: 'Please fill in a name, a description, instructions and at least one role.' }, { status: 400 });
  const input = parsed.data;

  const existing = input.id ? getSkill(input.id) : undefined;
  if (existing && existing.owner === 'system') return NextResponse.json({ error: 'Built-in skills cannot be edited. Create your own copy.' }, { status: 403 });
  if (existing && existing.owner !== viewer.userId && viewer.role !== 'leadership') return NextResponse.json({ error: 'Only the owner or Leadership can edit this skill.' }, { status: 403 });

  const mine = toolNames(viewer.role);
  const tooMuch = input.allowedTools.filter((t) => !mine.includes(t));
  if (tooMuch.length) return NextResponse.json({ error: `Your role cannot give these tools: ${tooMuch.join(', ')}` }, { status: 403 });

  return NextResponse.json(saveSkill(viewer.userId, input));
}
