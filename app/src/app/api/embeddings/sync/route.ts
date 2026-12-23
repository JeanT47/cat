import { NextResponse } from 'next/server';
import { getViewer } from '@/lib/session';
import { embeddingStatus, embeddingsConfigured, syncEmbeddings } from '@/services/embeddings';

/** Updates the search-by-meaning index: sends the model only what is new or changed. Leadership only; it spends a few tokens. */
export async function POST() {
  const viewer = await getViewer();
  if (viewer.role !== 'leadership') return NextResponse.json({ error: 'Only Leadership updates the search index.' }, { status: 403 });
  if (!embeddingsConfigured()) return NextResponse.json({ error: 'Set MISTRAL_API_KEY in app/.env.local and restart the app.' }, { status: 503 });
  try {
    const result = await syncEmbeddings(viewer.userId);
    return NextResponse.json({ ...result, status: embeddingStatus() });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 400 });
  }
}
