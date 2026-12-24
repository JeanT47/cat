'use client';

/** The moves a person may make on a skill: submit it, review it, switch it off. Which ones are shown is decided on the server. */
import { useRouter } from 'next/navigation';
import { useState } from 'react';

interface Props {
  id: string;
  can: { submit: boolean; review: boolean; retire: boolean };
  /** "Submit for review" for a shared skill, "Activate" for a personal one. */
  submitLabel: string;
}

export function SkillActions({ id, can, submitLabel }: Props) {
  const router = useRouter();
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function move(action: string) {
    setBusy(true);
    setError('');
    const response = await fetch('/api/skills', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action, id, note }) });
    const data = (await response.json()) as { error?: string };
    setBusy(false);
    if (data.error) return setError(data.error);
    setNote('');
    router.refresh();
  }

  return (
    <div style={{ marginTop: 8 }}>
      {(can.review || can.retire) && (
        <input value={note} onChange={(e) => setNote(e.target.value)} placeholder={can.review ? 'Note (needed to reject)' : 'Note (optional)'} aria-label="Note" style={{ width: '100%', marginBottom: 6 }} />
      )}
      <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
        {can.submit && <button className="btn small primary" disabled={busy} onClick={() => move('submit')}>{submitLabel}</button>}
        {can.review && <button className="btn small primary" disabled={busy} onClick={() => move('approve')}>Approve</button>}
        {can.review && <button className="btn small" disabled={busy} onClick={() => move('reject')}>Reject</button>}
        {can.retire && <button className="btn small" disabled={busy} onClick={() => move('retire')}>Switch off</button>}
        {error && <span className="small" style={{ color: 'var(--bad)' }}>{error}</span>}
      </div>
    </div>
  );
}
