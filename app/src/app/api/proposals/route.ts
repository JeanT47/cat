/**
 * One step on a staffing proposal: share it, answer, comment, cancel or apply. Any signed-in user; the service checks who may do what.
 * Body: `{ action: 'share', id, reviewers[], note? }`, `{ action: 'approve' | 'reject', id, comment? }`, `{ action: 'comment', id, text }`,
 * `{ action: 'cancel', id }` or `{ action: 'apply', id, sendInfo }`. Returns the updated card (plus `result` after an apply), or 400 with the reason.
 */
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getViewer } from '@/lib/session';
import { apply, cancel, cardOf, comment, decide, share } from '@/services/proposals';

const body = z.discriminatedUnion('action', [
  z.object({ action: z.literal('share'), id: z.string(), reviewers: z.array(z.string()).max(10), note: z.string().max(500).optional() }),
  z.object({ action: z.literal('approve'), id: z.string(), comment: z.string().max(500).optional() }),
  z.object({ action: z.literal('reject'), id: z.string(), comment: z.string().max(500).optional() }),
  z.object({ action: z.literal('comment'), id: z.string(), text: z.string().max(1000) }),
  z.object({ action: z.literal('cancel'), id: z.string() }),
  z.object({ action: z.literal('apply'), id: z.string(), sendInfo: z.boolean() }),
]);

export async function POST(request: Request) {
  const viewer = await getViewer();
  const parsed = body.safeParse(await request.json().catch(() => undefined));
  if (!parsed.success) return NextResponse.json({ error: 'Invalid request.' }, { status: 400 });
  const input = parsed.data;
  try {
    let result: unknown;
    switch (input.action) {
      case 'share': share(viewer, input.id, input.reviewers, input.note); break;
      case 'approve': decide(viewer, input.id, 'approve', input.comment); break;
      case 'reject': decide(viewer, input.id, 'reject', input.comment); break;
      case 'comment': comment(viewer, input.id, input.text); break;
      case 'cancel': cancel(viewer, input.id); break;
      case 'apply': result = await apply(viewer, input.id, input.sendInfo); break;
    }
    return NextResponse.json({ card: cardOf(viewer, input.id), result });
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 400 });
  }
}
