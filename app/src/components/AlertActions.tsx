'use client';

/** What a person can do with an alert: approve or reject the actions it proposes, change its status, record an answer. */
import { useRouter } from 'next/navigation';
import { useState } from 'react';

export interface ProposalView {
  id: string;
  summary: string;
  /** Text the person may edit before approving, with its label. */
  editable?: { label: string; value: string };
  /** The tool behind the action, shown so nothing is hidden: "Slack · Send a direct message". */
  tool: string;
  /** Whether it changes something outside Cat's-Eye. */
  write: boolean;
}

interface Props {
  alertKey: string;
  stage: string;
  proposals: ProposalView[];
  /** The latest question, to record its answer or decide on it. */
  pending?: { id: string; replyText?: string; suggestion?: { outcome: string; summary: string } };
}

async function post(url: string, body: unknown): Promise<{ error?: string }> {
  const response = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  return response.json();
}

export function AlertActions({ alertKey, stage, proposals, pending }: Props) {
  const router = useRouter();
  const [open, setOpen] = useState<string>('');
  const [edits, setEdits] = useState<Record<string, string>>(() => Object.fromEntries(proposals.filter((p) => p.editable).map((p) => [p.id, p.editable!.value])));
  const [reply, setReply] = useState('');
  const [replying, setReplying] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function run(url: string, body: unknown) {
    setBusy(true);
    setError('');
    const result = await post(url, body);
    setBusy(false);
    if (result.error) return setError(result.error);
    setOpen('');
    setReplying(false);
    router.refresh();
  }
  const status = (action: string) => run('/api/alerts/state', { key: alertKey, action });
  const decide = (p: ProposalView, decision: 'approve' | 'reject') => run('/api/alerts/action', { key: alertKey, proposalId: p.id, decision, edit: p.editable ? edits[p.id] : undefined });

  const closed = ['resolved', 'archived', 'snoozed', 'dismissed'].includes(stage);
  if (closed) return <button className="btn small" disabled={busy} onClick={() => status('reopen')}>Re-open</button>;

  return (
    <>
      {stage === 'replied' ? (
        <>
          <button className="btn small primary" disabled={busy} onClick={() => status('resolve')}>{pending?.suggestion?.outcome === 'resolve' ? 'Resolve (suggested)' : 'Resolve'}</button>
          <button className="btn small" disabled={busy} onClick={() => status('seen')}>{pending?.suggestion?.outcome === 'keep_open' ? 'Keep open (suggested)' : 'Keep open'}</button>
        </>
      ) : (
        <>
          {(stage === 'waiting' || stage === 'no_reply') && pending && !pending.replyText && (
            <button className="btn small" onClick={() => setReplying(!replying)}>Record the answer</button>
          )}
          {stage === 'new' && <button className="btn small" disabled={busy} onClick={() => status('seen')}>Mark as seen</button>}
          {stage !== 'waiting' && <button className="btn small" disabled={busy} onClick={() => status('resolve')}>Resolve</button>}
          <button className="btn small" disabled={busy} onClick={() => status('snooze')}>Snooze 7 days</button>
          <button className="btn small" disabled={busy} onClick={() => status('dismiss')}>Dismiss</button>
        </>
      )}

      {proposals.length > 0 && (
        <div style={{ flexBasis: '100%', marginTop: 6 }}>
          <div className="small muted">Proposed actions. Nothing runs until you approve it.</div>
          {proposals.map((p) => (
            <div key={p.id} style={{ border: '2px solid var(--border)', borderRadius: 8, padding: '8px 10px', margin: '6px 0' }}>
              <div><b>{p.summary}</b> <span className="small muted">· {p.tool}{p.write ? ' · changes something outside Cat\'s-Eye (simulated in the demo)' : ''}</span></div>
              {open === p.id && p.editable && (
                <label className="small" style={{ display: 'block', marginTop: 6 }}>{p.editable.label}
                  <textarea value={edits[p.id]} onChange={(e) => setEdits({ ...edits, [p.id]: e.target.value })} rows={p.editable.value.length > 120 ? 5 : 2} style={{ width: '100%' }} />
                </label>
              )}
              <div className="row" style={{ gap: 6, marginTop: 6 }}>
                <button className="btn small primary" disabled={busy || (p.editable && !edits[p.id]?.trim())} onClick={() => decide(p, 'approve')}>Approve and run</button>
                {p.editable && <button className="btn small" onClick={() => setOpen(open === p.id ? '' : p.id)}>{open === p.id ? 'Hide text' : 'Edit first'}</button>}
                <button className="btn small" disabled={busy} onClick={() => decide(p, 'reject')}>Reject</button>
              </div>
            </div>
          ))}
        </div>
      )}

      {replying && pending && (
        <div style={{ flexBasis: '100%' }}>
          <p className="small muted">Demo: type the answer received on Slack. With a real Slack connection, it would arrive by itself.</p>
          <textarea value={reply} onChange={(e) => setReply(e.target.value)} rows={3} style={{ width: '100%' }} aria-label="Answer received" />
          <button className="btn small primary" disabled={busy || !reply.trim()} onClick={() => run('/api/alerts/reply', { askId: pending.id, text: reply })}>Save the answer</button>
        </div>
      )}
      {error && <span className="small" style={{ color: 'var(--bad)', flexBasis: '100%' }}>{error}</span>}
    </>
  );
}
