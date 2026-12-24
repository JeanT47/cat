'use client';

/** Create or change a skill: instructions + the tools it may use + who may run it. Always saved as a draft. */
import { useRouter } from 'next/navigation';
import { useState } from 'react';

const ROLES = [
  { id: 'account_lead', label: 'Account lead' },
  { id: 'staffing_manager', label: 'Staffing manager' },
  { id: 'leadership', label: 'Leadership' },
];

export interface SkillFormValue {
  id: string;
  name: string;
  description: string;
  instructions: string;
  allowedTools: string[];
  allowedRoles: string[];
  scope: 'personal' | 'shared';
}

export function SkillForm({ tools, initial }: { tools: { name: string; description: string }[]; initial?: SkillFormValue }) {
  const router = useRouter();
  const [message, setMessage] = useState('');
  const [scope, setScope] = useState<'personal' | 'shared'>(initial?.scope ?? 'personal');

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const target = event.currentTarget;
    const form = new FormData(target);
    const res = await fetch('/api/skills', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        action: 'save', id: initial?.id, name: form.get('name'), description: form.get('description'), instructions: form.get('instructions'),
        allowedTools: form.getAll('tools'), allowedRoles: form.getAll('roles'), scope,
      }),
    });
    const data = (await res.json()) as { error?: string };
    if (data.error) setMessage(data.error);
    else { setMessage(initial ? 'Saved as a draft.' : ''); if (!initial) target.reset(); router.refresh(); }
  }

  return (
    <form onSubmit={submit} className="grid" style={{ maxWidth: 720 }}>
      <label className="small">Name<br /><input name="name" defaultValue={initial?.name} style={{ width: '100%' }} /></label>
      <label className="small">What it does (one line)<br /><input name="description" defaultValue={initial?.description} style={{ width: '100%' }} /></label>
      <label className="small">Instructions for the assistant<br /><textarea name="instructions" rows={5} defaultValue={initial?.instructions} style={{ width: '100%' }} placeholder="Say what to look at, which tools to call, and how to answer." /></label>
      <fieldset className="small"><legend>Tools it may use</legend>
        {tools.map((t) => <label key={t.name} style={{ display: 'block' }}><input type="checkbox" name="tools" value={t.name} defaultChecked={initial?.allowedTools.includes(t.name)} /> <b>{t.name}</b> <span className="muted">{t.description}</span></label>)}
      </fieldset>
      <fieldset className="small"><legend>Who may run it</legend>
        <label style={{ display: 'block' }}><input type="radio" checked={scope === 'personal'} onChange={() => setScope('personal')} /> Only me. No review needed.</label>
        <label style={{ display: 'block' }}><input type="radio" checked={scope === 'shared'} onChange={() => setScope('shared')} /> Other people, after a review (a skill for Leadership is reviewed by Leadership, any other by a staffing manager or Leadership).</label>
        {scope === 'shared' && (
          <div style={{ marginTop: 6 }}>
            {ROLES.map((r) => <label key={r.id} style={{ marginRight: 14 }}><input type="checkbox" name="roles" value={r.id} defaultChecked={initial?.allowedRoles.includes(r.id)} /> {r.label}</label>)}
          </div>
        )}
      </fieldset>
      <div className="row"><button className="btn primary">{initial ? 'Save changes' : 'Save as a draft'}</button><span className="small" style={{ color: message.startsWith('Saved') ? 'var(--ok)' : 'var(--bad)' }}>{message}</span></div>
    </form>
  );
}
