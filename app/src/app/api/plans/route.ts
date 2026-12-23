import { NextResponse } from 'next/server';
import { getViewer } from '@/lib/session';
import { createPlan } from '@/services/plans';

/** Creates a draft staffing plan for a deal. */
export async function POST(req: Request) {
  const viewer = await getViewer();
  if (viewer.role === 'account_lead') return NextResponse.json({ error: 'Only a staffing manager prepares staffing.' }, { status: 403 });
  const { dealId } = (await req.json()) as { dealId: string };
  try {
    return NextResponse.json({ id: createPlan(viewer, dealId).id });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 400 });
  }
}
