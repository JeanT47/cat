/** Inbox actions: extract proposals from a text, accept or reject one. */
import { NextResponse } from 'next/server';
import { llmConfigured } from '@/llm/mistral';
import { getViewer } from '@/lib/session';
import { acceptChange, extractChanges, rejectChange } from '@/services/ingest';

/**
 * Body: `{ action, id?, kind?, text? }`. `extract` (staffing manager or Leadership only) reads `text` and returns
 * `{ found }`, the number of proposals stored; 503 without MISTRAL_API_KEY. `accept` and `reject` need `id`, return `{ ok: true }`,
 * and `accept` applies the proposal. Errors come back as 400.
 */
export async function POST(request: Request) {
  const viewer = await getViewer();
  const body = (await request.json()) as { action: 'extract' | 'accept' | 'reject'; id?: string; kind?: 'email' | 'transcript'; text?: string };
  try {
    if (body.action === 'extract') {
      if (viewer.role === 'account_lead') return NextResponse.json({ error: 'Only a staffing manager or Leadership can import texts.' }, { status: 403 });
      if (!llmConfigured()) return NextResponse.json({ error: 'Reading texts needs the assistant: add MISTRAL_API_KEY to app/.env.local.' }, { status: 503 });
      if (!body.text?.trim()) return NextResponse.json({ error: 'Paste a text first.' }, { status: 400 });
      const changes = await extractChanges(viewer, body.kind ?? 'email', body.text);
      return NextResponse.json({ found: changes.length });
    }
    if (!body.id) return NextResponse.json({ error: 'Missing id' }, { status: 400 });
    if (body.action === 'accept') acceptChange(viewer, body.id);
    else rejectChange(viewer, body.id);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 400 });
  }
}
