/** Acknowledge, snooze, dismiss or re-open an alert, for the current user only. */
import { NextResponse } from 'next/server';
import { getIndex } from '@/db/repository';
import { setAlertState } from '@/db/store';
import { addDays } from '@/domain/dates';
import { getViewer } from '@/lib/session';

const SNOOZE_DAYS = 7;

/**
 * Any signed-in user, for their own alert states only. Body: `{ key, action, note? }` with action
 * `acknowledge`, `snooze` (7 days), `dismiss` or `reopen`. Returns `{ ok: true }`, or 400 for a missing key or unknown action.
 */
export async function POST(request: Request) {
  const viewer = await getViewer();
  const { key, action, note } = (await request.json()) as { key?: string; action?: string; note?: string };
  if (!key) return NextResponse.json({ error: 'Missing alert key' }, { status: 400 });

  const today = getIndex().snapshot.today;
  switch (action) {
    case 'acknowledge': setAlertState(viewer.userId, key, { status: 'acknowledged', note }); break;
    case 'snooze': setAlertState(viewer.userId, key, { status: 'snoozed', snoozedUntil: addDays(today, SNOOZE_DAYS), note }); break;
    case 'dismiss': setAlertState(viewer.userId, key, { status: 'dismissed', note }); break;
    case 'reopen': setAlertState(viewer.userId, key, null); break;
    default: return NextResponse.json({ error: 'Unknown action' }, { status: 400 });
  }
  return NextResponse.json({ ok: true });
}
