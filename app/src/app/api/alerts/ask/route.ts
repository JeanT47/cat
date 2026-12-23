/** Ask a question about an alert on Slack (simulated direct message), or record the answer that came back. */
import { NextResponse } from 'next/server';
import { getViewer } from '@/lib/session';
import { recordReply, sendAsk } from '@/services/alert-actions';

/**
 * Anyone who can see the alert. Body: `{ action: 'send', key, text }` sends the question and puts the alert in "waiting for a reply";
 * `{ action: 'reply', askId, text }` stores the answer received and returns the model's suggestion (or none).
 * Returns `{ ok: true, proposal? }`, or 400 with the reason.
 */
export async function POST(request: Request) {
  const viewer = await getViewer();
  const body = (await request.json()) as { action?: string; key?: string; askId?: string; text?: string };
  try {
    if (body.action === 'send' && body.key) {
      sendAsk(viewer, body.key, body.text ?? '');
      return NextResponse.json({ ok: true });
    }
    if (body.action === 'reply' && body.askId) {
      const proposal = await recordReply(viewer, body.askId, body.text ?? '');
      return NextResponse.json({ ok: true, proposal });
    }
    return NextResponse.json({ error: 'Unknown action' }, { status: 400 });
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 400 });
  }
}
