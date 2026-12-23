/** Record the answer received to a question asked about an alert. */
import { NextResponse } from 'next/server';
import { getViewer } from '@/lib/session';
import { recordReply } from '@/services/alert-actions';

/**
 * Anyone who can see the alert. Body: `{ askId, text }`. Stores the answer and returns the small model's suggestion, if a key is set.
 * Returns `{ ok: true, proposal? }`, or 400 with the reason. With a real Slack connection this route is called by the Slack events endpoint instead.
 */
export async function POST(request: Request) {
  const viewer = await getViewer();
  const { askId, text } = (await request.json()) as { askId?: string; text?: string };
  if (!askId) return NextResponse.json({ error: 'Missing askId' }, { status: 400 });
  try {
    return NextResponse.json({ ok: true, proposal: await recordReply(viewer, askId, text ?? '') });
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 400 });
  }
}
