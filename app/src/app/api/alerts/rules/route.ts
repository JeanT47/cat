/** Changes the thresholds of an alert rule. Leadership only. */
import { NextResponse } from 'next/server';
import { saveRuleSetting } from '@/db/store';
import { getViewer } from '@/lib/session';

/**
 * Leadership only (403 otherwise). Body: `{ id, enabled, params }` (rule id, on/off, numeric thresholds).
 * Returns `{ ok: true }`, or 400 with the error (for example an unknown rule). The change is audited.
 */
export async function POST(request: Request) {
  const viewer = await getViewer();
  if (viewer.role !== 'leadership') return NextResponse.json({ error: 'Only Leadership can change alert rules.' }, { status: 403 });
  const { id, enabled, params } = (await request.json()) as { id: string; enabled: boolean; params: Record<string, number> };
  try {
    saveRuleSetting(viewer.userId, id, enabled, params ?? {});
    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 400 });
  }
}
