/**
 * Matching cards. Staffing manager or Leadership only (the service refuses an account lead).
 * Body: `{ action: 'answer', dealId, roleId, personId, decision: 'go' | 'no_go', reason? }`
 * or `{ action: 'plan', dealId, picks: [{ roleId, personId }] }`. 'plan' returns `{ card }`, the proposal to apply or share.
 */
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getViewer } from '@/lib/session';
import { planFromPicks, recordAnswer } from '@/services/matching';
import { cardOf } from '@/services/proposals';

const body = z.discriminatedUnion('action', [
  z.object({ action: z.literal('answer'), dealId: z.string(), roleId: z.string(), personId: z.string(), decision: z.enum(['go', 'no_go']), reason: z.string().max(40).optional() }),
  z.object({ action: z.literal('plan'), dealId: z.string(), picks: z.array(z.object({ roleId: z.string(), personId: z.string() })).max(40) }),
]);

export async function POST(request: Request) {
  const viewer = await getViewer();
  const parsed = body.safeParse(await request.json().catch(() => undefined));
  if (!parsed.success) return NextResponse.json({ error: 'Invalid request.' }, { status: 400 });
  const input = parsed.data;
  try {
    if (input.action === 'answer') {
      recordAnswer(viewer, input);
      return NextResponse.json({ ok: true });
    }
    return NextResponse.json({ card: cardOf(viewer, planFromPicks(viewer, input.dealId, input.picks)) });
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 400 });
  }
}
