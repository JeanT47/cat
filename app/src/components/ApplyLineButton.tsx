'use client';

/** Applies one proposed assignment after an explicit confirmation. */
import { useRouter } from 'next/navigation';
import { useState } from 'react';

export function ApplyLineButton({ planId, roleId, personId, personName }: { planId: string; roleId: string; personId: string; personName: string }) {
  const router = useRouter();
  const [error, setError] = useState('');

  async function apply() {
    if (!confirm(`Assign ${personName} to this role? This changes the staffing.`)) return;
    const res = await fetch(`/api/plans/${planId}/apply`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ roleId, personId }) });
    const body = (await res.json()) as { error?: string };
    if (body.error) setError(body.error);
    else router.refresh();
  }

  return (
    <>
      <button className="btn small primary" onClick={apply}>Apply</button>
      {error && <div className="small" style={{ color: 'var(--bad)' }}>{error}</div>}
    </>
  );
}
