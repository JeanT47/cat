'use client';

/**
 * Form to ask a location for people on a deal: by profile (skill, seniority), for a named person,
 * or as a replacement for somebody already on the deal.
 */
import { useRouter } from 'next/navigation';
import { useState } from 'react';

interface Props {
  dealId: string;
  defaultStart: string;
  defaultEnd: string;
  locations: { id: string; name: string }[];
  skills: { id: string; name: string }[];
  /** People who can be asked for by name (those the viewer may see). */
  people: { id: string; name: string; location: string }[];
  /** People currently on the deal, who can be replaced. */
  onDeal: { id: string; name: string }[];
  defaultLocationId?: string;
}

export function RequestForm({ dealId, defaultStart, defaultEnd, locations, skills, people, onDeal, defaultLocationId }: Props) {
  const router = useRouter();
  const [message, setMessage] = useState('');

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const typedName = String(form.get('personName') ?? '').trim().toLowerCase();
    const personId = typedName ? people.find((p) => `${p.name} (${p.location})`.toLowerCase() === typedName || p.name.toLowerCase() === typedName)?.id : undefined;
    if (typedName && !personId) {
      setMessage('Pick the name from the suggestions, or leave it empty.');
      return;
    }
    const res = await fetch('/api/requests', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        dealId,
        locationId: form.get('locationId'),
        description: form.get('description'),
        skillId: form.get('skillId') || undefined,
        seniority: form.get('seniority') || undefined,
        personId,
        replacesPersonId: form.get('replacesPersonId') || undefined,
        allocationPct: Number(form.get('allocationPct')),
        start: form.get('start'),
        end: form.get('end'),
      }),
    });
    const body = (await res.json()) as { error?: string };
    if (body.error) setMessage(body.error);
    else router.push('/requests');
  }

  return (
    <form onSubmit={submit} className="grid cols-3" style={{ alignItems: 'end' }}>
      <label className="small">Location asked<br />
        <select name="locationId" defaultValue={defaultLocationId}>{locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</select>
      </label>
      <label className="small">Skill<br />
        <select name="skillId"><option value="">Any</option>{skills.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
      </label>
      <label className="small">Seniority<br />
        <select name="seniority"><option value="">Any</option>{['junior', 'mid', 'senior', 'manager', 'partner'].map((s) => <option key={s}>{s}</option>)}</select>
      </label>
      <label className="small">Ask for a specific person (optional)<br />
        <input name="personName" list="request-people" placeholder="Start typing a name" autoComplete="off" />
        <datalist id="request-people">{people.map((p) => <option key={p.id} value={`${p.name} (${p.location})`} />)}</datalist>
      </label>
      <label className="small">Replace somebody on this deal (optional)<br />
        <select name="replacesPersonId"><option value="">Nobody</option>{onDeal.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
      </label>
      <label className="small">Allocation %<br /><input type="number" name="allocationPct" defaultValue={100} min={5} max={100} /></label>
      <label className="small">From<br /><input type="date" name="start" defaultValue={defaultStart} /></label>
      <label className="small">To<br /><input type="date" name="end" defaultValue={defaultEnd} /></label>
      <label className="small span-2">What you need<br /><input name="description" style={{ width: '100%' }} placeholder="e.g. one senior RAG engineer for 3 months (optional if you named a person)" /></label>
      <div className="row"><button className="btn primary">Send request</button><span className="small" style={{ color: 'var(--bad)' }}>{message}</span></div>
    </form>
  );
}
