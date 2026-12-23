'use client';

/** Edit an email and save it as a draft. Nothing is sent from here. */
import { useRouter } from 'next/navigation';
import { useState } from 'react';

export function EmailEditor({ to, subject, body }: { to: string; subject: string; body: string }) {
  const router = useRouter();
  const [message, setMessage] = useState('');

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const res = await fetch('/api/outbox', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ to: form.get('to'), subject: form.get('subject'), body: form.get('body') }) });
    const data = (await res.json()) as { id?: string; error?: string };
    if (data.id) router.push(`/outbox/${data.id}`);
    else setMessage(data.error ?? 'Could not save');
  }

  return (
    <form onSubmit={save} className="grid" style={{ maxWidth: 720 }}>
      <label className="small">To<br /><input name="to" defaultValue={to} style={{ width: '100%' }} /></label>
      <label className="small">Subject<br /><input name="subject" defaultValue={subject} style={{ width: '100%' }} /></label>
      <label className="small">Text<br /><textarea name="body" defaultValue={body} rows={14} style={{ width: '100%' }} /></label>
      <div className="row"><button className="btn primary">Save draft</button><span className="small" style={{ color: 'var(--bad)' }}>{message}</span></div>
    </form>
  );
}
