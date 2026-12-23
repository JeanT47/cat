'use client';

/** The four things a user can do with an alert. */
import { useRouter } from 'next/navigation';

const ACTIONS = [
  { action: 'acknowledge', label: 'Acknowledge' },
  { action: 'snooze', label: 'Snooze 7 days' },
  { action: 'dismiss', label: 'Dismiss' },
];

export function AlertActions({ alertKey, hidden }: { alertKey: string; hidden?: boolean }) {
  const router = useRouter();

  async function send(action: string) {
    await fetch('/api/alerts/state', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ key: alertKey, action }) });
    router.refresh();
  }

  if (hidden) return <button className="btn small" onClick={() => send('reopen')}>Re-open</button>;
  return (
    <>
      {ACTIONS.map((a) => <button key={a.action} className="btn small" onClick={() => send(a.action)}>{a.label}</button>)}
    </>
  );
}
