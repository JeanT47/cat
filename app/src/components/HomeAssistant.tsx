'use client';

/**
 * The home page of Cat's-Eye: what matters today (each item opens the page to act on it, or can be discussed in the chat),
 * then the chat for everything else.
 */
import Link from 'next/link';
import { useState } from 'react';
import { ChatPanel, type IncomingQuestion } from './ChatPanel';
import { SeverityBadge } from './ui';

interface Item {
  id: string;
  severity: 'info' | 'warning' | 'critical';
  title: string;
  detail: string;
  href: string;
  ask: string;
}

interface Props {
  greeting: string;
  items: Item[];
  total: number;
  skills: { id: string; name: string }[];
  suggestions: string[];
  initialQuestion?: string;
  configured: boolean;
}

export function HomeAssistant({ greeting, items, total, skills, suggestions, initialQuestion, configured }: Props) {
  const [incoming, setIncoming] = useState<IncomingQuestion>();
  const [expanded, setExpanded] = useState(false);

  return (
    <div className="home-split">
      {expanded ? (
        <div className="card home-briefing collapsed row">
          <span><b>{total}</b> alerts need a look</span>
          <button type="button" className="btn small" onClick={() => setExpanded(false)}>Show alerts</button>
        </div>
      ) : (
      <div className="card home-briefing">
        <h2>{greeting}. Here is what matters today.</h2>
        {items.length === 0 && <p className="muted">Nothing needs your attention right now.</p>}
        <div className="list">
          {items.map((item) => (
            <div key={item.id} className="row" style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
              <Link href={item.href} style={{ flex: '1 1 320px', minWidth: 0 }}>
                <SeverityBadge severity={item.severity} /> <b>{item.title}</b>
                <div className="small muted">{item.detail}</div>
              </Link>
              <div className="row" style={{ gap: 6 }}>
                <Link className="btn small primary" href={item.href}>Open</Link>
                <button className="btn small" onClick={() => setIncoming({ id: Date.now(), text: item.ask })} disabled={!configured} title={configured ? '' : 'Needs a Mistral key'}>Ask Cat&apos;s-Eye</button>
              </div>
            </div>
          ))}
        </div>
        {total > items.length && <p className="small muted" style={{ marginTop: 10 }}>{total - items.length} more in <Link href="/alerts" style={{ textDecoration: 'underline' }}>Alerts</Link>.</p>}
      </div>
      )}
      <ChatPanel skills={skills} suggestions={suggestions} initialQuestion={initialQuestion} incoming={incoming} configured={configured} expanded={expanded} onExpandedChange={setExpanded} />
    </div>
  );
}
