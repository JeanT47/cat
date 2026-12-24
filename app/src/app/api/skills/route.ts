/**
 * Create or change a skill (always saved as a draft), and move it through its life: submit, review, retire.
 * Rights come from `domain/skills.ts`: nobody gives a skill a tool their own role lacks, nobody approves their own shared skill
 * (except Leadership), and a skill always runs with the rights of whoever runs it.
 */
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getViewer } from '@/lib/session';
import { retire, review, saveDraft, submit } from '@/services/skills';

const Role = z.enum(['account_lead', 'staffing_manager', 'leadership']);
const Save = z.object({
  action: z.literal('save'),
  id: z.string().optional(),
  name: z.string().min(3).max(80),
  description: z.string().min(3).max(200),
  instructions: z.string().min(10).max(4000),
  allowedTools: z.array(z.string()),
  allowedRoles: z.array(Role),
  scope: z.enum(['personal', 'shared']),
}).refine((s) => s.scope === 'personal' || s.allowedRoles.length > 0, { message: 'A shared skill needs at least one role.' });
const Move = z.object({ action: z.enum(['submit', 'approve', 'reject', 'retire']), id: z.string(), note: z.string().max(500).optional() });

/**
 * Any signed-in user, on skills they may see. Body: `{ action: 'save', id?, name, description, instructions, allowedTools, allowedRoles, scope }`
 * or `{ action: 'submit' | 'approve' | 'reject' | 'retire', id, note? }` (a rejection needs a note).
 * Returns the skill. 400 for invalid input or a move the rules do not allow, with the reason.
 */
export async function POST(request: Request) {
  const viewer = await getViewer();
  const body = await request.json();
  try {
    if (body?.action === 'save') {
      const parsed = Save.safeParse(body);
      if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'Please fill in a name, a description and instructions.' }, { status: 400 });
      const { action: _action, ...input } = parsed.data;
      return NextResponse.json(saveDraft(viewer, { ...input, allowedRoles: input.scope === 'personal' ? [viewer.role] : input.allowedRoles }));
    }
    const move = Move.safeParse(body);
    if (!move.success) return NextResponse.json({ error: 'Unknown action' }, { status: 400 });
    const { action, id, note } = move.data;
    if (action === 'submit') return NextResponse.json(submit(viewer, id));
    if (action === 'retire') return NextResponse.json(retire(viewer, id, note));
    return NextResponse.json(review(viewer, id, action, note));
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 400 });
  }
}
