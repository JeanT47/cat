'use client';

/**
 * Chat with Cat's-Eye. `skills` are the skills the current role may run; none selected = free chat.
 * A question can also arrive from outside the panel (`incoming`), for example from a briefing item.
 */
import { useEffect, useRef, useState } from 'react';
import { RichText } from './RichText';

interface Turn {
  role: 'user' | 'assistant';
  content: string;
  trace?: { tool: string }[];
}

/** A question sent from outside the panel; a new `id` sends it again. */
export interface IncomingQuestion {
  id: number;
  text: string;
}

interface Props {
  skills: { id: string; name: string }[];
  suggestions: string[];
  initialQuestion?: string;
  incoming?: IncomingQuestion;
  configured: boolean;
}

export function ChatPanel({ skills, suggestions, initialQuestion, incoming, configured }: Props) {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [input, setInput] = useState(initialQuestion ?? '');
  const [skillId, setSkillId] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [fullScreen, setFullScreen] = useState(false);
  const logEnd = useRef<HTMLDivElement>(null);
  const turnsRef = useRef<Turn[]>([]);
  const lastIncoming = useRef(0);

  async function send(question: string) {
    if (!question.trim() || busy) return;
    const next: Turn[] = [...turnsRef.current, { role: 'user', content: question }];
    turnsRef.current = next;
    setTurns(next);
    setInput('');
    setBusy(true);
    setError('');
    const res = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ messages: next.map(({ role, content }) => ({ role, content })), skillId: skillId || undefined }),
    });
    const data = (await res.json()) as { text?: string; trace?: { tool: string }[]; error?: string };
    setBusy(false);
    if (data.error) {
      setError(data.error);
      return;
    }
    turnsRef.current = [...next, { role: 'assistant', content: data.text ?? '', trace: data.trace }];
    setTurns(turnsRef.current);
  }

  useEffect(() => {
    if (incoming && incoming.id !== lastIncoming.current) {
      lastIncoming.current = incoming.id;
      void send(incoming.text);
    }
    // `send` only reads refs and stable setters, so it is safe to leave out of the dependencies.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [incoming]);

  // Keep the newest message in view.
  useEffect(() => { if (turns.length > 0 || busy) logEnd.current?.scrollIntoView({ block: 'end' }); }, [turns, busy]);

  // Escape leaves the full screen.
  useEffect(() => {
    if (!fullScreen) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setFullScreen(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [fullScreen]);

  return (
    <div className={`card chat-panel${fullScreen ? ' full' : ''}`}>
      {!configured && <p className="small" style={{ color: 'var(--warn)' }}>Free questions need a Mistral key (MISTRAL_API_KEY in app/.env.local). The briefing above and the rest of the app work without it.</p>}
      <div className="row chat-head">
        <b>Ask Cat&apos;s-Eye</b>
        <label className="small">Skill{' '}
          <select value={skillId} onChange={(e) => setSkillId(e.target.value)}>
            <option value="">Free question</option>
            {skills.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </label>
        <button type="button" className="btn small chat-full" onClick={() => setFullScreen(!fullScreen)}>{fullScreen ? 'Exit full screen (Esc)' : 'Full screen'}</button>
      </div>
      <div className="chat-log">
        {turns.length === 0 && (
          <div className="chips">{suggestions.map((s) => <button key={s} className="chip" onClick={() => send(s)}>{s}</button>)}</div>
        )}
        {turns.map((t, i) => (
          <div key={i} className={`msg ${t.role}`}>
            <RichText text={t.content} />
            {t.trace && t.trace.length > 0 && <div className="small muted">Used: {t.trace.map((s) => s.tool).join(', ')}</div>}
          </div>
        ))}
        {busy && <div className="muted small">Thinking...</div>}
        {error && <div className="small" style={{ color: 'var(--bad)' }}>{error}</div>}
        <div ref={logEnd} />
      </div>
      <form className="row chat-form" onSubmit={(e) => { e.preventDefault(); void send(input); }}>
        <input value={input} onChange={(e) => setInput(e.target.value)} placeholder="Ask about people, deals, alerts, or tell me what to do..." style={{ flex: 1, minWidth: 200 }} />
        <button className="btn primary" disabled={busy}>Send</button>
      </form>
    </div>
  );
}
