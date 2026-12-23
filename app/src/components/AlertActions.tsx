'use client';

/** What a person can do with an alert: change its status, ask a question on Slack, record the answer. */
import { useRouter } from 'next/navigation';
import { useState } from 'react';

interface Props {
  alertKey: string;
  stage: string;
  /** The question this alert proposes, when there is someone to ask. */
  ask?: { recipientName: string; text: string };
  /** The latest question, to record its answer or decide on it. */
  pending?: { id: string; replyText?: string; suggestion?: { outcome: string; summary: string } };
}

async function post(url: string, body: unknown): Promise<{ error?: string; proposal?: unknown }> {
  const response = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  return response.json();
}

export function AlertActions({ alertKey, stage, ask, pending }: Props) {
  const router = useRouter();
  const [mode, setMode] = useState<'none' | 'ask' | 'reply'>('none');
  const [text, setText] = useState(ask?.text ?? '');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function run(url: string, body: unknown) {
    setBusy(true);
    setError('');
    const result = await post(url, body);
    setBusy(false);
    if (result.error) return setError(result.error);
    setMode('none');
    router.refresh();
  }
  const status = (action: string) => run('/api/alerts/state', { key: alertKey, action });

  const closed = stage === 'resolved' || stage === 'archived' || stage === 'snoozed' || stage === 'dismissed';
  if (closed) return <button className="btn small" disabled={busy} onClick={() => status('reopen')}>Re-open</button>;

  const askButton = ask && (
    <button className="btn small primary" onClick={() => { setText(ask.text); setMode(mode === 'ask' ? 'none' : 'ask'); }}>
      {stage === 'no_reply' ? 'Ask again on Slack' : 'Ask on Slack'}
    </button>
  );

  return (
    <>
      {stage === 'replied' ? (
        <>
          <button className="btn small primary" disabled={busy} onClick={() => status('resolve')}>
            {pending?.suggestion?.outcome === 'resolve' ? 'Resolve (suggested)' : 'Resolve'}
          </button>
          <button className="btn small" disabled={busy} onClick={() => status('seen')}>
            {pending?.suggestion?.outcome === 'keep_open' ? 'Keep open (suggested)' : 'Keep open'}
          </button>
          {askButton}
        </>
      ) : (
        <>
          {askButton}
          {(stage === 'waiting' || stage === 'no_reply') && pending && !pending.replyText && (
            <button className="btn small" onClick={() => { setText(''); setMode(mode === 'reply' ? 'none' : 'reply'); }}>Record the answer</button>
          )}
          {stage === 'new' && <button className="btn small" disabled={busy} onClick={() => status('seen')}>Mark as seen</button>}
          {stage !== 'waiting' && <button className="btn small" disabled={busy} onClick={() => status('resolve')}>Resolve</button>}
          <button className="btn small" disabled={busy} onClick={() => status('snooze')}>Snooze 7 days</button>
          <button className="btn small" disabled={busy} onClick={() => status('dismiss')}>Dismiss</button>
        </>
      )}

      {mode === 'ask' && ask && (
        <div style={{ flexBasis: '100%' }}>
          <p className="small muted">Direct message to {ask.recipientName}. You can edit it. It is shown in the Slack page (simulated): nothing leaves the app.</p>
          <textarea value={text} onChange={(e) => setText(e.target.value)} rows={5} style={{ width: '100%' }} aria-label="Message" />
          <button className="btn small primary" disabled={busy || !text.trim()} onClick={() => run('/api/alerts/ask', { action: 'send', key: alertKey, text })}>Send (simulated)</button>
        </div>
      )}
      {mode === 'reply' && pending && (
        <div style={{ flexBasis: '100%' }}>
          <p className="small muted">Demo: type the answer received on Slack. With a real Slack connection, it would arrive by itself.</p>
          <textarea value={text} onChange={(e) => setText(e.target.value)} rows={3} style={{ width: '100%' }} aria-label="Answer received" />
          <button className="btn small primary" disabled={busy || !text.trim()} onClick={() => run('/api/alerts/ask', { action: 'reply', askId: pending.id, text })}>Save the answer</button>
        </div>
      )}
      {error && <span className="small" style={{ color: 'var(--bad)', flexBasis: '100%' }}>{error}</span>}
    </>
  );
}
