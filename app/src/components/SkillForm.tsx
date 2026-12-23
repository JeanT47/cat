'use client';

/** Create a skill: instructions + the tools it may use + who may run it. */
import { useRouter } from 'next/navigation';
import { useState } from 'react';

const ROLES = [
  { id: 'account_lead', label: 'Account lead' },
  { id: 'staffing_manager', label: 'Staffing manager' },
  { id: 'leadership', label: 'Leadership' },
];

export function SkillForm({ tools }: { tools: { name: string; description: string }[] }) {
  const router = useRouter();
  const [message, setMessage] = useState('');

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const res = await fetch('/api/skills', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        name: form.get('name'), description: form.get('description'), instructions: form.get('instructions'),
        allowedTools: form.getAll('tools'), allowedRoles: form.getAll('roles'), status: form.get('publish') ? 'published' : 'draft',
      }),
    });
    const data = (await res.json()) as { error?: string };
    if (data.error) setMessage(data.error);
    else { setMessage(''); (event.target as HTMLFormElement).reset(); router.refresh(); }
  }

  return (
    <form onSubmit={submit} className="grid" style={{ maxWidth: 720 }}>
      <label className="small">Name<br /><input name="name" style={{ width: '100%' }} /></label>
      <label className="small">What it does (one line)<br /><input name="description" style={{ width: '100%' }} /></label>
      <label className="small">Instructions for the assistant<br /><textarea name="instructions" rows={5} style={{ width: '100%' }} placeholder="Say what to look at, which tools to call, and how to answer." /></label>
      <fieldset className="small"><legend>Tools it may use</legend>
        {tools.map((t) => <label key={t.name} style={{ display: 'block' }}><input type="checkbox" name="tools" value={t.name} /> <b>{t.name}</b> <span className="muted">{t.description}</span></label>)}
      </fieldset>
      <fieldset className="small"><legend>Who may run it</legend>
        {ROLES.map((r) => <label key={r.id} style={{ marginRight: 14 }}><input type="checkbox" name="roles" value={r.id} /> {r.label}</label>)}
      </fieldset>
      <label className="small"><input type="checkbox" name="publish" /> Publish now (otherwise it stays a draft)</label>
      <div className="row"><button className="btn primary">Save skill</button><span className="small" style={{ color: 'var(--bad)' }}>{message}</span></div>
    </form>
  );
}
