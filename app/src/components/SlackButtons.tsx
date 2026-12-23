'use client';

/** Two ways to "post" a drafted Slack message: in the app's own feed (simulated) or for real through the webhook. */
import { useRouter } from 'next/navigation';
import { useState } from 'react';

export function SlackButtons({ id, canPostForReal }: { id: string; canPostForReal: boolean }) {
  const router = useRouter();
  const [error, setError] = useState('');

  async function post(mode: 'simulate' | 'real') {
    if (mode === 'real' && !confirm('Post this message for real to the Slack channel?')) return;
    const res = await fetch(`/api/slack/${id}/post`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ mode, confirmed: mode === 'real' }) });
    const data = (await res.json()) as { error?: string };
    if (data.error) setError(data.error);
    else router.refresh();
  }

  return (
    <div className="row" style={{ gap: 6 }}>
      <button className="btn small primary" onClick={() => post('simulate')}>Post to the feed</button>
      {canPostForReal && <button className="btn small" onClick={() => post('real')}>Post to Slack for real</button>}
      {error && <span className="small" style={{ color: 'var(--bad)' }}>{error}</span>}
    </div>
  );
}
