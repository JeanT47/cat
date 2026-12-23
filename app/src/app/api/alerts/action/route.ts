/** Approve or reject an action an alert proposes (Slack message, CRM note, calendar event...). */
import { NextResponse } from 'next/server';
import { getViewer } from '@/lib/session';
import { decideAction } from '@/services/alert-actions';

/**
 * Anyone who can see the alert and whose role may use the tool. Body: `{ key, proposalId, decision: approve | reject, edit? }`.
 * `edit` replaces the one field the proposal lets a person change. The action itself is looked up on the server from the alert: the body cannot name a tool.
 * Returns `{ ok: true, message }`, or 400 with the reason (also when the tool failed).
 */
export async function POST(request: Request) {
  const viewer = await getViewer();
  const { key, proposalId, decision, edit } = (await request.json()) as { key?: string; proposalId?: string; decision?: string; edit?: string };
  if (!key || !proposalId || (decision !== 'approve' && decision !== 'reject')) return NextResponse.json({ error: 'Missing key, proposalId or decision' }, { status: 400 });
  try {
    return NextResponse.json({ ok: true, message: await decideAction(viewer, key, proposalId, decision, edit) });
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 400 });
  }
}
