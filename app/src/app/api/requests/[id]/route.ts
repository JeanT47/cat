/** A staffing manager (or Leadership) accepts or refuses a request sent to a location. */
import { NextResponse } from 'next/server';
import { decideRequest, listRequests } from '@/db/store';
import { getViewer } from '@/lib/session';

/**
 * Leadership, or the staffing manager of the request's location (403 otherwise). Body: `{ status: "accepted" | "refused", note? }`.
 * Returns `{ ok: true }`; 404 for an unknown request, 400 for another status. The decision is audited.
 */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const viewer = await getViewer();
  const { id } = await params;
  const { status, note } = (await request.json()) as { status?: string; note?: string };
  const target = listRequests().find((r) => r.id === id);
  if (!target) return NextResponse.json({ error: 'Unknown request' }, { status: 404 });
  if (target.status !== 'open') return NextResponse.json({ error: 'This request was already decided.' }, { status: 400 });
  if (status !== 'accepted' && status !== 'refused') return NextResponse.json({ error: 'Unknown decision' }, { status: 400 });
  const allowed = viewer.role === 'leadership' || (viewer.role === 'staffing_manager' && viewer.locationId === target.locationId);
  if (!allowed) return NextResponse.json({ error: 'Only the staffing manager of the requested location can decide.' }, { status: 403 });
  decideRequest(viewer.userId, id, status, note ?? '');
  return NextResponse.json({ ok: true });
}
