/**
 * Posts a drafted Slack message. `mode: "simulate"` shows it in the app's Slack feed. `mode: "real"` posts it to the channel behind
 * SLACK_WEBHOOK_URL and requires `confirmed: true`, which the page only sets after the user clicked "OK" for this message.
 */
import { NextResponse } from 'next/server';
import { getSlack } from '@/db/store';
import { getViewer } from '@/lib/session';
import { postForReal, simulatePost } from '@/services/slack';

/**
 * Staffing manager or Leadership, on the Slack message `id`, and only while it is still a draft.
 * Body: `{ mode: "simulate" | "real", confirmed? }`. Returns `{ ok: true }`; 400 if a real post lacks `confirmed: true`, is not configured, is a direct message, or Slack refuses.
 */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const viewer = await getViewer();
  if (viewer.role === 'account_lead') return NextResponse.json({ error: 'Only a staffing manager or Leadership posts announcements.' }, { status: 403 });
  const { id } = await params;
  const { mode, confirmed } = (await request.json()) as { mode?: string; confirmed?: boolean };
  const message = getSlack(id);
  if (!message) return NextResponse.json({ error: 'Unknown message' }, { status: 404 });
  if (message.status !== 'draft') return NextResponse.json({ error: 'Only a draft can be posted.' }, { status: 400 });
  try {
    if (mode === 'simulate') simulatePost(viewer.userId, id);
    else if (mode === 'real' && confirmed === true) await postForReal(viewer.userId, id);
    else return NextResponse.json({ error: 'A real post needs an explicit confirmation.' }, { status: 400 });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 400 });
  }
}
