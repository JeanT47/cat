/** Small presentational blocks used on every page. */
import Link from 'next/link';
import type { ReactNode } from 'react';
import type { Severity } from '@/domain/alerts/types';
import type { TargetStatus } from '@/domain/targets';

export function Kpi({ label, value, sub }: { label: string; value: ReactNode; sub?: ReactNode }) {
  return (
    <div className="card kpi">
      <h3>{label}</h3>
      <div className="value">{value}</div>
      {sub && <div className="sub">{sub}</div>}
    </div>
  );
}

const STATUS: Record<TargetStatus, { cls: string; text: string; icon: string }> = {
  'on-track': { cls: 'ok', text: 'On track', icon: '●' },
  'at-risk': { cls: 'warn', text: 'At risk', icon: '▲' },
  'off-track': { cls: 'bad', text: 'Off track', icon: '■' },
};

/** Status always shows an icon and a word, never colour alone. */
export function StatusBadge({ status }: { status: TargetStatus }) {
  const s = STATUS[status];
  return <span className={`badge ${s.cls}`}>{s.icon} {s.text}</span>;
}

const SEVERITY: Record<Severity, { cls: string; icon: string }> = {
  critical: { cls: 'bad', icon: '■' },
  warning: { cls: 'warn', icon: '▲' },
  info: { cls: 'info', icon: '●' },
};

export function SeverityBadge({ severity }: { severity: Severity }) {
  const s = SEVERITY[severity];
  return <span className={`badge ${s.cls}`}>{s.icon} {severity}</span>;
}

/** Horizontal bar for a 0-1 value, with an optional target tick. */
export function Bar({ value, target }: { value: number; target?: number }) {
  return (
    <div className="bar" title={`${Math.round(value * 100)}%`}>
      <i style={{ width: `${Math.min(100, Math.max(0, value * 100))}%` }} />
      {target !== undefined && <b style={{ left: `${Math.min(100, target * 100)}%` }} />}
    </div>
  );
}

/** Tiny inline trend drawn with SVG, no chart library needed. */
export function Sparkline({ values }: { values: number[] }) {
  if (values.length < 2) return null;
  const w = 70, h = 20;
  const points = values.map((v, i) => `${(i / (values.length - 1)) * w},${h - Math.min(1, Math.max(0, v)) * h}`).join(' ');
  return (
    <svg width={w} height={h} aria-hidden="true">
      <polyline points={points} fill="none" stroke="var(--brand)" strokeWidth="1.6" />
    </svg>
  );
}

export function PageTitle({ title, sub }: { title: string; sub?: ReactNode }) {
  return (
    <div style={{ marginBottom: 14 }}>
      <h1>{title}</h1>
      {sub && <div className="muted">{sub}</div>}
    </div>
  );
}

/** A name that links to its page when the viewer may open it (`href` given), and is plain text otherwise. */
export function NameLink({ href, children, bold = true }: { href?: string; children: ReactNode; bold?: boolean }) {
  const content = bold ? <b>{children}</b> : children;
  return href ? <Link href={href}>{content}</Link> : <>{content}</>;
}

/** Colour of the badge for the states used by requests, messages and proposals. */
const STATE_BADGE: Record<string, string> = {
  open: 'warn', draft: 'warn', pending: 'warn',
  accepted: 'ok', sent: 'ok', posted: 'ok', applied: 'ok',
  refused: 'bad', failed: 'bad', rejected: 'bad',
  simulated: 'info',
};

/** A state word (open, accepted, draft, sent...) as a coloured badge; unknown states get the neutral colour. */
export function StateBadge({ state }: { state: string }) {
  return <span className={`badge ${STATE_BADGE[state] ?? 'brand'}`}>{state}</span>;
}

/** Plain-words message for a table or card with nothing to show. */
export function Empty({ children }: { children: ReactNode }) {
  return <p className="muted small empty">{children}</p>;
}
