'use client';

/** Demo sign-in from the landing page: picks the person, then opens their home. */
import { useRouter } from 'next/navigation';
import { useState } from 'react';

export function EnterButton({ userId, label }: { userId: string; label: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function enter() {
    setBusy(true);
    const response = await fetch('/api/session', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ userId }) });
    const { home } = (await response.json()) as { home?: string };
    router.push(home ?? '/home');
  }

  return <button className="lp-start" onClick={enter} disabled={busy}>{busy ? 'LOADING...' : label}</button>;
}
