'use client';

/** Demo sign-in: choose who you are. The server redirects to that role's home page. */
import { useRouter } from 'next/navigation';

interface Option {
  id: string;
  label: string;
}

export function PersonaSwitcher({ current, options }: { current: string; options: Option[] }) {
  const router = useRouter();

  async function change(userId: string) {
    const res = await fetch('/api/session', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ userId }) });
    const { home } = (await res.json()) as { home: string };
    router.push(home);
    router.refresh();
  }

  return (
    <label className="persona" style={{ margin: 0 }}>
      <span className="small muted persona-label">Viewing as </span>
      <select value={current} onChange={(e) => change(e.target.value)} style={{ display: 'inline-block', margin: 0 }}>
        {options.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
      </select>
    </label>
  );
}
