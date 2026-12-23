import { NextResponse } from 'next/server';
import { getViewer } from '@/lib/session';
import { applyPlanLine } from '@/services/plans';

/** Applies one line of a plan. The page asks for confirmation before calling this. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const viewer = await getViewer();
  const { id } = await params;
  const { roleId, personId } = (await req.json()) as { roleId: string; personId: string };
  try {
    applyPlanLine(viewer, id, roleId, personId);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 400 });
  }
}
