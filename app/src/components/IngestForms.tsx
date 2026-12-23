'use client';

/** Inbox forms: paste a text to read, and accept/reject buttons for each proposal. */
import { useRouter } from 'next/navigation';
import { useState } from 'react';

async function call(payload: Record<string, unknown>) {
  const res = await fetch('/api/ingest', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload) });
  return (await res.json()) as { error?: string; found?: number };
}

export function PasteForm({ sample }: { sample: string }) {
  const router = useRouter();
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [text, setText] = useState('');

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    const data = await call({ action: 'extract', kind: form.get('kind'), text });
    setBusy(false);
    setMessage(data.error ?? `${data.found} proposal(s) found.`);
    if (!data.error) router.refresh();
  }

  return (
    <form onSubmit={submit} className="grid" style={{ maxWidth: 720 }}>
      <label className="small">Type <select name="kind"><option value="email">Email</option><option value="transcript">Meeting transcript</option></select></label>
      <textarea name="text" rows={8} value={text} onChange={(e) => setText(e.target.value)} placeholder="Paste an email or meeting transcript here (no real personal data; no confidential or executive meetings)." style={{ width: '100%' }} />
      <div className="row">
        <button className="btn primary" disabled={busy}>{busy ? 'Reading...' : 'Find proposed changes'}</button>
        {sample && <button type="button" className="btn" onClick={() => { setText(sample); setMessage(''); }}>Use a sample meeting</button>}
        <span className="small muted">{message}</span>
      </div>
    </form>
  );
}

export function DecisionButtons({ id }: { id: string }) {
  const router = useRouter();
  const [error, setError] = useState('');

  async function decide(action: 'accept' | 'reject') {
    if (action === 'accept' && !confirm('Apply this change?')) return;
    const data = await call({ action, id });
    if (data.error) setError(data.error);
    else router.refresh();
  }

  return (
    <div className="row" style={{ gap: 6 }}>
      <button className="btn small primary" onClick={() => decide('accept')}>Accept</button>
      <button className="btn small" onClick={() => decide('reject')}>Reject</button>
      {error && <span className="small" style={{ color: 'var(--bad)' }}>{error}</span>}
    </div>
  );
}
