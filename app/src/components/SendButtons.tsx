'use client';

/** Two ways to "send" a draft: simulated (stays in the app) or a real test send to the configured test inbox. */
import { useRouter } from 'next/navigation';
import { useState } from 'react';

export function SendButtons({ id, realSendConfigured }: { id: string; realSendConfigured: boolean }) {
  const router = useRouter();
  const [error, setError] = useState('');

  async function send(mode: 'simulate' | 'test') {
    if (mode === 'test' && !confirm('Send this email for real to the test inbox?')) return;
    const res = await fetch(`/api/outbox/${id}/send`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ mode, confirmed: mode === 'test' }) });
    const data = (await res.json()) as { error?: string };
    if (data.error) setError(data.error);
    else router.refresh();
  }

  return (
    <div className="row">
      <button className="btn" onClick={() => send('simulate')}>Simulate sending</button>
      <button className="btn primary" onClick={() => send('test')} disabled={!realSendConfigured} title={realSendConfigured ? '' : 'Set RESEND_API_KEY, EMAIL_FROM and TEST_EMAIL_TO in .env.local'}>Send test to my inbox</button>
      {!realSendConfigured && <span className="small muted">Real sending is not configured yet.</span>}
      {error && <span className="small" style={{ color: 'var(--bad)' }}>{error}</span>}
    </div>
  );
}
