'use client';

/** Accept or refuse a staffing request. */
import { useRouter } from 'next/navigation';

export function RequestDecision({ id }: { id: string }) {
  const router = useRouter();

  async function decide(status: 'accepted' | 'refused') {
    const note = prompt(status === 'accepted' ? 'Note for the requester (optional)' : 'Why are you refusing? (optional)') ?? '';
    await fetch(`/api/requests/${id}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ status, note }) });
    router.refresh();
  }

  return (
    <div className="row" style={{ gap: 6 }}>
      <button className="btn small primary" onClick={() => decide('accepted')}>Accept</button>
      <button className="btn small" onClick={() => decide('refused')}>Refuse</button>
    </div>
  );
}
