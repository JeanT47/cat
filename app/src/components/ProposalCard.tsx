'use client';

/**
 * A staffing proposal: the plan, who validated it, and the buttons the viewer may use (apply, share, answer, comment, cancel).
 * Used under the assistant's answer and on the Validations page. Which buttons show is decided by the server (`card.can`).
 */
import Link from 'next/link';
import { useState } from 'react';
import type { ProposalCard as Card } from '@/services/proposals';

const TONE: Record<Card['status'], string> = { draft: 'brand', shared: 'warn', approved: 'ok', rejected: 'bad', applied: 'ok', cancelled: 'info' };
const DECISION: Record<string, string> = { pending: 'waiting', approved: 'approved', rejected: 'refused' };

type Panel = 'apply' | 'share' | undefined;

export function ProposalCardView({ initial, showDealLink = true }: { initial: Card; showDealLink?: boolean }) {
  const [card, setCard] = useState(initial);
  const [panel, setPanel] = useState<Panel>();
  const [picked, setPicked] = useState<string[]>([]);
  const [note, setNote] = useState('');
  const [sendInfo, setSendInfo] = useState(true);
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const [done, setDone] = useState('');
  const [busy, setBusy] = useState(false);

  async function act(body: Record<string, unknown>) {
    setBusy(true);
    setError('');
    const res = await fetch('/api/proposals', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id: card.id, ...body }) });
    const data = (await res.json()) as { error?: string; card?: Card; result?: { assigned: number; emailed: boolean; emailError?: string } };
    setBusy(false);
    if (data.error || !data.card) return setError(data.error ?? 'Something went wrong.');
    setCard(data.card);
    setPanel(undefined);
    setText('');
    if (data.result) setDone(`Applied: ${data.result.assigned} ${data.result.assigned === 1 ? 'person' : 'people'} staffed${data.result.emailed ? ', information sent' : ''}.${data.result.emailError ? ` The email failed: ${data.result.emailError}` : ''}`);
  }

  const { can } = card;
  return (
    <div className="card" style={{ margin: '8px 0', background: 'var(--card)' }}>
      <div className="row" style={{ justifyContent: 'space-between', alignItems: 'baseline' }}>
        <b>Staffing proposal{showDealLink ? <>: <Link href={`/deals/${card.dealId}`}>{card.dealName}</Link></> : null}</b>
        <span className={`badge ${TONE[card.status]}`}>{card.statusLabel}</span>
      </div>
      <div className="small muted">By {card.createdByName}, {card.createdOn}</div>
      <table style={{ marginTop: 8 }}>
        <thead><tr><th>Role</th><th>Person</th><th className="num">Match</th></tr></thead>
        <tbody>
          {card.lines.map((l, i) => (
            <tr key={i}>
              <td>{l.roleLabel}</td>
              <td>{l.personLink ? <Link href={l.personLink}>{l.person}</Link> : l.person}{l.where && <span className="small muted"> · {l.where}</span>}{l.note && <div className="small muted">{l.note}</div>}</td>
              <td className="num">{l.matchScore ?? '-'}</td>
            </tr>
          ))}
        </tbody>
      </table>

      {card.reviews.length > 0 && (
        <div style={{ marginTop: 8 }}>
          <div className="small"><b>Validation</b> (everybody must approve)</div>
          {card.reviews.map((r) => (
            <div key={r.name} className="small">
              <span className={`badge ${r.decision === 'approved' ? 'ok' : r.decision === 'rejected' ? 'bad' : 'info'}`}>{DECISION[r.decision]}</span> {r.name}{r.comment ? <span className="muted">: {r.comment}</span> : null}
            </div>
          ))}
        </div>
      )}
      {card.comments.length > 0 && (
        <div style={{ marginTop: 8 }}>
          {card.comments.map((c, i) => <div key={i} className="small"><b>{c.author}</b> <span className="muted">{c.onDay}</span>: {c.text}</div>)}
        </div>
      )}

      {done && <p className="small" style={{ color: 'var(--ok)' }}>{done}</p>}
      {error && <p className="small" style={{ color: 'var(--bad)' }}>{error}</p>}

      {panel === 'apply' && (
        <div className="small" style={{ background: 'var(--brand-soft)', borderRadius: 8, padding: '8px 10px', marginTop: 8 }}>
          <b>Apply this staffing?</b> {card.info.slackTo.length} {card.info.slackTo.length === 1 ? 'person' : 'people'} will be assigned to {card.dealName} and the change is logged.
          <label style={{ display: 'block', marginTop: 6 }}><input type="checkbox" checked={sendInfo} onChange={(e) => setSendInfo(e.target.checked)} /> Also send the information</label>
          {sendInfo && (
            <div className="muted" style={{ margin: '4px 0 0 20px' }}>
              <div>Slack (simulated) to: {card.info.slackTo.join(', ')}</div>
              {card.info.email && <details><summary>Email to {card.info.email.to} (test inbox, or simulated)</summary><div style={{ whiteSpace: 'pre-wrap' }}><b>{card.info.email.subject}</b>{'\n'}{card.info.email.body}</div></details>}
            </div>
          )}
          <div className="row" style={{ marginTop: 8, gap: 6 }}>
            <button className="btn small primary" disabled={busy} onClick={() => act({ action: 'apply', sendInfo })}>Confirm and apply</button>
            <button className="btn small" onClick={() => setPanel(undefined)}>Not now</button>
          </div>
        </div>
      )}

      {panel === 'share' && (
        <div className="small" style={{ background: 'var(--brand-soft)', borderRadius: 8, padding: '8px 10px', marginTop: 8 }}>
          <b>Who should validate it with you?</b> Everybody you pick must approve before you can apply.
          <div style={{ maxHeight: 140, overflow: 'auto', margin: '6px 0' }}>
            {card.invitees.map((p) => (
              <label key={p.id} style={{ display: 'block' }}>
                <input type="checkbox" checked={picked.includes(p.id)} onChange={(e) => setPicked(e.target.checked ? [...picked, p.id] : picked.filter((x) => x !== p.id))} /> {p.name} <span className="muted">{p.roleLabel}</span>
              </label>
            ))}
          </div>
          <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="A word for them (optional)" style={{ width: '100%' }} />
          <div className="row" style={{ marginTop: 8, gap: 6 }}>
            <button className="btn small primary" disabled={busy || picked.length === 0} onClick={() => act({ action: 'share', reviewers: picked, note })}>Send for validation</button>
            <button className="btn small" onClick={() => setPanel(undefined)}>Not now</button>
          </div>
        </div>
      )}

      {can.decide && (
        <div style={{ marginTop: 8 }}>
          <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Your comment (needed to refuse)" aria-label="Comment" style={{ width: '100%', marginBottom: 6 }} />
          <div className="row" style={{ gap: 6 }}>
            <button className="btn small primary" disabled={busy} onClick={() => act({ action: 'approve', comment: text })}>Approve</button>
            <button className="btn small" disabled={busy} onClick={() => act({ action: 'reject', comment: text })}>Refuse</button>
          </div>
        </div>
      )}

      {!panel && (can.apply || can.share || can.cancel) && (
        <div className="row" style={{ marginTop: 10, gap: 6, flexWrap: 'wrap' }}>
          {can.apply && <button className="btn small primary" onClick={() => setPanel('apply')}>Apply</button>}
          {can.share && <button className="btn small" onClick={() => setPanel('share')}>{card.status === 'rejected' ? 'Share again' : 'Share for validation'}</button>}
          {can.cancel && <button className="btn small" disabled={busy} onClick={() => confirm('Cancel this proposal?') && act({ action: 'cancel' })}>Cancel</button>}
        </div>
      )}

      {can.comment && !can.decide && (
        <form className="row" style={{ marginTop: 8, gap: 6 }} onSubmit={(e) => { e.preventDefault(); if (text.trim()) void act({ action: 'comment', text }); }}>
          <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Add a comment" aria-label="Add a comment" style={{ flex: 1, minWidth: 0 }} />
          <button className="btn small" disabled={busy}>Send</button>
        </form>
      )}
    </div>
  );
}
