/** Change the shared status of an alert: seen, snooze, dismiss, resolve or re-open. */
import { NextResponse } from 'next/server';
import { getViewer } from '@/lib/session';
import { changeStatus, type StatusAction } from '@/services/alert-actions';

const ACTIONS: StatusAction[] = ['seen', 'snooze', 'dismiss', 'resolve', 'reopen'];

/**
 * Anyone who can see the alert. Body: `{ key, action, note? }`. The status is shared: everybody who sees the alert sees it change,
 * and the person who acts becomes its owner. Returns `{ ok: true }`, 400 for a missing key, an unknown action, or an alert the user cannot see.
 */
export async function POST(request: Request) {
  const viewer = await getViewer();
  const { key, action, note } = (await request.json()) as { key?: string; action?: StatusAction; note?: string };
  if (!key) return NextResponse.json({ error: 'Missing alert key' }, { status: 400 });
  if (!action || !ACTIONS.includes(action)) return NextResponse.json({ error: 'Unknown action' }, { status: 400 });
  try {
    changeStatus(viewer, key, action, note);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 400 });
  }
}
