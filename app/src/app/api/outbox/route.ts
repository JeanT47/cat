/** Saves an email draft. */
import { NextResponse } from 'next/server';
import { saveDraft } from '@/db/store';
import { getViewer } from '@/lib/session';

/**
 * Any signed-in user. Body: `{ to, subject, body }`, all required (400 otherwise).
 * Stores the email as a draft, sends nothing, and returns `{ id }`.
 */
export async function POST(request: Request) {
  const viewer = await getViewer();
  const { to, subject, body } = (await request.json()) as { to?: string; subject?: string; body?: string };
  if (!to || !subject || !body) return NextResponse.json({ error: 'Recipient, subject and text are required.' }, { status: 400 });
  return NextResponse.json({ id: saveDraft(viewer.userId, to, subject, body).id });
}
