'use client';

/** Updates the search-by-meaning index (Leadership). Only new or changed items are sent to the model. */
import { useRouter } from 'next/navigation';
import { useState } from 'react';

export function SyncEmbeddingsButton({ pending, configured }: { pending: number; configured: boolean }) {
  const router = useRouter();
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  async function sync() {
    if (!confirm(`Send ${pending} new or changed texts to the embedding model? This uses a small number of tokens.`)) return;
    setBusy(true);
    setMessage('');
    const res = await fetch('/api/embeddings/sync', { method: 'POST' });
    const data = (await res.json()) as { error?: string; embedded?: number; tokens?: number };
    setBusy(false);
    if (data.error) setMessage(data.error);
    else {
      setMessage(`Done: ${data.embedded} updated, ${data.tokens} tokens used.`);
      router.refresh();
    }
  }

  return (
    <div className="row">
      <button className="btn primary" onClick={sync} disabled={!configured || busy || pending === 0} title={configured ? '' : 'Set MISTRAL_API_KEY in .env.local first'}>
        {busy ? 'Updating...' : pending === 0 ? 'Index is up to date' : `Update the index (${pending})`}
      </button>
      {message && <span className="small">{message}</span>}
    </div>
  );
}
