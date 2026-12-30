/** One chat turn: the page sends the conversation so far, the assistant answers using tools. */
import { NextResponse } from 'next/server';
import { ask } from '@/llm/assistant';
import { llmConfigured } from '@/llm/mistral';
import { getViewer } from '@/lib/session';
import { cardOf } from '@/services/proposals';

/**
 * Any signed-in user; the assistant only uses the tools and data their role allows. Body: `{ messages, skillId? }`
 * (only the last 20 messages are used). Returns `{ text, trace, proposals }` (proposals: cards of the staffing plans prepared), 503 if MISTRAL_API_KEY is missing, 400 with the error otherwise.
 */
export async function POST(request: Request) {
  const viewer = await getViewer();
  if (!llmConfigured()) return NextResponse.json({ error: 'The assistant is not configured yet: add MISTRAL_API_KEY to app/.env.local and restart.' }, { status: 503 });
  const { messages, skillId } = (await request.json()) as { messages: { role: 'user' | 'assistant'; content: string }[]; skillId?: string };
  if (!Array.isArray(messages) || messages.length === 0) return NextResponse.json({ error: 'No message to answer.' }, { status: 400 });
  try {
    const reply = await ask(viewer, messages.slice(-20), skillId);
    const { proposalIds, ...rest } = reply;
    return NextResponse.json({ ...rest, proposals: proposalIds.map((id) => cardOf(viewer, id)) });
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 400 });
  }
}
