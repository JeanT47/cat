/**
 * Sends a drafted email. `mode: "simulate"` only marks it as sent. `mode: "test"` really sends it to the
 * test inbox and requires `confirmed: true`, which the page only sets after the user clicked "OK" for this message.
 */
import { NextResponse } from 'next/server';
import { getMessage } from '@/db/store';
import { getViewer } from '@/lib/session';
import { simulateSend, sendTest } from '@/services/email';

/**
 * The author of the outbox message `id` (or Leadership), and only while it is still a draft. Body: `{ mode: "simulate" | "test", confirmed? }`.
 * Returns `{ ok: true }`; 400 if a `test` send lacks `confirmed: true`, if real sending is not configured, or if Resend fails.
 */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const viewer = await getViewer();
  const { id } = await params;
  const { mode, confirmed } = (await request.json()) as { mode?: string; confirmed?: boolean };
  const message = getMessage(id);
  if (!message || (viewer.role !== 'leadership' && message.createdBy !== viewer.userId)) return NextResponse.json({ error: 'Unknown message' }, { status: 404 });
  if (message.status !== 'draft') return NextResponse.json({ error: 'Only a draft can be sent.' }, { status: 400 });
  try {
    if (mode === 'simulate') simulateSend(viewer.userId, id);
    else if (mode === 'test' && confirmed === true) await sendTest(viewer.userId, id);
    else return NextResponse.json({ error: 'A real send needs an explicit confirmation.' }, { status: 400 });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 400 });
  }
}
