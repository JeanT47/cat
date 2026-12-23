'use client';

/** Edits the thresholds of one alert rule. */
import { useRouter } from 'next/navigation';
import { useState } from 'react';

interface Props {
  id: string;
  title: string;
  description: string;
  enabled: boolean;
  params: Record<string, number>;
  paramLabels: Record<string, string>;
  editable: boolean;
}

export function RuleForm({ id, title, description, enabled, params, paramLabels, editable }: Props) {
  const router = useRouter();
  const [isEnabled, setEnabled] = useState(enabled);
  const [values, setValues] = useState(params);
  const [message, setMessage] = useState('');

  async function save() {
    const res = await fetch('/api/alerts/rules', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id, enabled: isEnabled, params: values }) });
    const body = (await res.json()) as { error?: string };
    setMessage(body.error ?? 'Saved');
    if (!body.error) router.refresh();
  }

  return (
    <div className="card">
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <b>{title}</b>
        <label className="small"><input type="checkbox" checked={isEnabled} disabled={!editable} onChange={(e) => setEnabled(e.target.checked)} /> Enabled</label>
      </div>
      <p className="muted small">{description}</p>
      <div className="row" style={{ flexWrap: 'wrap', gap: 12 }}>
        {Object.keys(values).map((key) => (
          <label key={key} className="small">
            {paramLabels[key] ?? key}<br />
            <input type="number" value={values[key]} disabled={!editable} style={{ width: 90 }}
              onChange={(e) => setValues({ ...values, [key]: Number(e.target.value) })} />
          </label>
        ))}
      </div>
      {editable && <div className="row" style={{ marginTop: 8 }}><button className="btn small primary" onClick={save}>Save</button><span className="small muted">{message}</span></div>}
    </div>
  );
}
