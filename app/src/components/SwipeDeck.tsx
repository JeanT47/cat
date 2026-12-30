'use client';

/**
 * Matching cards: the mission on one side, the candidate on the other. Go (right, arrow, button) or No go (left, arrow, button).
 * A No go asks why. Answers are saved one by one; at the end the Go answers become a staffing proposal (Apply or Share).
 * A swipe never changes staffing: it only builds a draft plan.
 */
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { nextCard } from '@/domain/matching';
import type { MatchCandidate, MatchDeck } from '@/services/matching';
import type { ProposalCard } from '@/services/proposals';
import { ProposalCardView } from './ProposalCard';

interface Props {
  deck: MatchDeck;
  reasons: { id: string; label: string }[];
}

const SWIPE_PX = 110;

export function SwipeDeck({ deck, reasons }: Props) {
  const [goes, setGoes] = useState<Record<string, string>>({});
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  const [history, setHistory] = useState<{ roleId: string; personId: string; decision: 'go' | 'no_go' }[]>([]);
  const [asking, setAsking] = useState(false);
  const [drag, setDrag] = useState(0);
  const [error, setError] = useState('');
  const [proposal, setProposal] = useState<ProposalCard>();
  const start = useRef<number | undefined>(undefined);

  const position = nextCard(deck.roles.map((r) => ({ roleId: r.roleId, candidates: r.candidates })), goes, hidden);
  const role = position && deck.roles[position.roleIndex];
  const candidate: MatchCandidate | undefined = role?.candidates[position!.candidateIndex];

  const send = useCallback(async (body: Record<string, unknown>) => {
    const res = await fetch('/api/matching', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ dealId: deck.dealId, ...body }) });
    const data = (await res.json()) as { error?: string; card?: ProposalCard };
    if (data.error) { setError(data.error); return undefined; }
    setError('');
    return data;
  }, [deck.dealId]);

  const go = useCallback(async () => {
    if (!role || !candidate || asking) return;
    if (!(await send({ action: 'answer', roleId: role.roleId, personId: candidate.personId, decision: 'go' }))) return;
    setGoes((g) => ({ ...g, [role.roleId]: candidate.personId }));
    setHistory((h) => [...h, { roleId: role.roleId, personId: candidate.personId, decision: 'go' }]);
  }, [role, candidate, asking, send]);

  const noGo = useCallback(async (reason?: string) => {
    if (!role || !candidate) return;
    if (!(await send({ action: 'answer', roleId: role.roleId, personId: candidate.personId, decision: 'no_go', reason }))) return;
    setHidden((h) => new Set(h).add(`${role.roleId}:${candidate.personId}`));
    setHistory((h) => [...h, { roleId: role.roleId, personId: candidate.personId, decision: 'no_go' }]);
    setAsking(false);
  }, [role, candidate, send]);

  function undo() {
    const last = history[history.length - 1];
    if (!last) return;
    setHistory(history.slice(0, -1));
    if (last.decision === 'go') setGoes(({ [last.roleId]: _removed, ...rest }) => rest);
    else setHidden((h) => { const next = new Set(h); next.delete(`${last.roleId}:${last.personId}`); return next; });
    setAsking(false);
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!candidate || (e.target as HTMLElement).closest('input, textarea, select')) return;
      if (e.key === 'ArrowRight') { e.preventDefault(); void go(); }
      if (e.key === 'ArrowLeft') { e.preventDefault(); setAsking(true); }
      if (e.key === 'Escape') setAsking(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [candidate, go]);

  async function makePlan() {
    const picks = Object.entries(goes).map(([roleId, personId]) => ({ roleId, personId }));
    const data = await send({ action: 'plan', picks });
    if (data?.card) setProposal(data.card);
  }

  if (proposal) {
    return (
      <>
        <p className="small muted">Here is the plan built from your Go answers. Nothing is staffed until you apply it.</p>
        <ProposalCardView initial={proposal} showDealLink={false} />
      </>
    );
  }

  if (!candidate || !role) {
    const picked = deck.roles.filter((r) => goes[r.roleId]);
    const left = deck.roles.filter((r) => !goes[r.roleId]);
    return (
      <div className="card">
        <h2>{picked.length ? 'Your picks' : 'No pick'}</h2>
        {picked.map((r) => <div key={r.roleId}><b>{r.title}</b>: {r.candidates.find((c) => c.personId === goes[r.roleId])?.name}</div>)}
        {left.length > 0 && <p className="small muted">Nobody picked for: {left.map((r) => r.title).join(', ')}.</p>}
        {error && <p className="small" style={{ color: 'var(--bad)' }}>{error}</p>}
        <div className="row" style={{ gap: 8, marginTop: 10 }}>
          {picked.length > 0 && <button className="btn primary" onClick={makePlan}>Make the plan</button>}
          {history.length > 0 && <button className="btn" onClick={undo}>Undo the last answer</button>}
          <Link className="btn" href="/matching">Other deals</Link>
        </div>
      </div>
    );
  }

  const roleNumber = deck.roles.findIndex((r) => r.roleId === role.roleId) + 1;
  const tone = drag > 30 ? 'go' : drag < -30 ? 'nogo' : '';
  return (
    <div className="swipe">
      <div className="small muted">Role {roleNumber} of {deck.roles.length} · candidate {position!.candidateIndex + 1} of {role.candidates.length}</div>
      <div
        className={`swipe-card ${tone}`}
        style={{ transform: `translateX(${drag}px) rotate(${drag / 40}deg)`, transition: start.current === undefined ? 'transform .2s' : 'none' }}
        onPointerDown={(e) => { if ((e.target as HTMLElement).closest('button')) return; start.current = e.clientX; (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); }}
        onPointerMove={(e) => { if (start.current !== undefined) setDrag(e.clientX - start.current); }}
        onPointerUp={() => { const moved = drag; start.current = undefined; setDrag(0); if (moved > SWIPE_PX) void go(); else if (moved < -SWIPE_PX) setAsking(true); }}
        onPointerCancel={() => { start.current = undefined; setDrag(0); }}
      >
        <div className="swipe-side">
          <div className="small muted">THE MISSION</div>
          <h3>{role.title}</h3>
          <div>{role.detail}</div>
          <div className="small muted" style={{ marginTop: 6 }}>{deck.mission}</div>
        </div>
        <div className="swipe-side">
          <div className="small muted">THE CANDIDATE</div>
          <div className="row" style={{ justifyContent: 'space-between', alignItems: 'baseline' }}>
            <h3><Link href={`/people/${candidate.personId}`}>{candidate.name}</Link></h3>
            <span className="swipe-score">{candidate.score}</span>
          </div>
          <div>{candidate.profile}</div>
          <div className="small muted">{candidate.where} · {candidate.freePct}% free at the start · {candidate.sectorYears} years in the sector</div>
          <div className="small" style={{ margin: '6px 0' }}>{candidate.skills.join(' · ')}</div>
          <div className="swipe-parts">
            {candidate.parts.map((p) => <div key={p.label} className="small"><span>{p.label}</span><span className="bar"><i style={{ width: `${p.value}%` }} /></span></div>)}
          </div>
          {candidate.reasons.length > 0 && <ul className="small" style={{ margin: '6px 0 0', paddingLeft: 18 }}>{candidate.reasons.map((r) => <li key={r}>{r}</li>)}</ul>}
        </div>
      </div>

      {asking ? (
        <div className="card" style={{ marginTop: 10 }}>
          <b>Why not?</b> <span className="small muted">It is kept to help the tool learn. The person can come back another day.</span>
          <div className="chips" style={{ marginTop: 8 }}>
            {reasons.map((r) => <button key={r.id} className="chip" onClick={() => noGo(r.id)}>{r.label}</button>)}
            <button className="chip" onClick={() => noGo(undefined)}>No reason</button>
            <button className="chip" onClick={() => setAsking(false)}>Back</button>
          </div>
        </div>
      ) : (
        <div className="row swipe-buttons">
          <button className="btn" onClick={() => setAsking(true)}>← No go</button>
          {history.length > 0 && <button className="btn small" onClick={undo}>Undo</button>}
          <button className="btn primary" onClick={go}>Go →</button>
        </div>
      )}
      {error && <p className="small" style={{ color: 'var(--bad)' }}>{error}</p>}
      <p className="small muted">Swipe the card, use the arrow keys, or the buttons.</p>
    </div>
  );
}
