'use client';

/** "Prepare staffing": creates a draft plan for the deal (nothing is assigned yet) and opens it. */
import { useRouter } from 'next/navigation';
import { useState } from 'react';

export function PrepareStaffingButton({ dealId }: { dealId: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function prepare() {
    setBusy(true);
    const res = await fetch('/api/plans', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ dealId }) });
    const body = (await res.json()) as { id?: string; error?: string };
    setBusy(false);
    if (body.id) router.push(`/plans/${body.id}`);
    else alert(body.error ?? 'Could not prepare the plan');
  }

  return <button className="btn small primary" onClick={prepare} disabled={busy}>{busy ? 'Preparing...' : 'Prepare staffing'}</button>;
}
