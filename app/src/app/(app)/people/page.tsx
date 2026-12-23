import Link from 'next/link';
import { Empty, PageTitle } from '@/components/ui';
import { getIndex } from '@/db/repository';
import { allocationOnDay } from '@/domain/capacity';
import { flatten, href } from '@/lib/format';
import { getViewer } from '@/lib/session';
import { makeLinker } from '@/services/links';
import { isAvailable, visiblePeople } from '@/services/rights';

const MAX_SHOWN = 100;

export default async function PeoplePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const viewer = await getViewer();
  const params = flatten(await searchParams);
  const ix = getIndex();
  const q = (params.q ?? '').toLowerCase();
  const planningHref = makeLinker(ix, viewer).planning({ q: params.q, skill: params.skill, location: params.location, focus: params.available ? 'free' : undefined });

  const people = visiblePeople(ix, viewer)
    .filter((p) => !params.location || p.locationId === params.location)
    .filter((p) => !params.available || isAvailable(ix, p))
    .filter((p) => !params.skill || (p.skills[params.skill] ?? 0) >= 3)
    .filter((p) => !q || p.name.toLowerCase().includes(q))
    .sort((a, b) => a.name.localeCompare(b.name));

  return (
    <>
      <PageTitle title="People" sub={viewer.role === 'leadership' ? 'Everybody.' : 'Your own people, and everybody who is available.'} />
      <form action="/people" className="row" style={{ marginBottom: 12 }}>
        <input name="q" placeholder="Search a name" defaultValue={params.q} />
        <select name="location" defaultValue={params.location ?? ''}>
          <option value="">All locations</option>
          {ix.snapshot.locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
        </select>
        <select name="skill" defaultValue={params.skill ?? ''}>
          <option value="">Any skill (level 3+)</option>
          {ix.snapshot.skills.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
        <label className="small"><input type="checkbox" name="available" value="1" defaultChecked={!!params.available} /> Available only</label>
        <button className="btn small">Filter</button>
        <Link className="btn small" href={href('/people', {})}>Reset</Link>
        {planningHref && <Link className="btn small" href={planningHref}>See in planning</Link>}
      </form>
      <p className="muted small">{people.length} people{people.length > MAX_SHOWN ? `, showing the first ${MAX_SHOWN}` : ''}.</p>
      <div className="card">
        <table>
          <thead><tr><th>Name</th><th>Location</th><th>Function</th><th>Seniority</th><th className="num">Allocated today</th><th>Next change</th></tr></thead>
          <tbody>
            {people.slice(0, MAX_SHOWN).map((p) => {
              const today = ix.snapshot.today;
              const nextEnd = (ix.assignmentsByPerson.get(p.id) ?? []).filter((a) => a.end >= today).map((a) => a.end).sort()[0];
              return (
                <tr key={p.id} className="click">
                  <td><Link href={`/people/${p.id}`}><b>{p.name}</b></Link></td>
                  <td>{ix.location.get(p.locationId)?.name}</td>
                  <td>{p.fn}</td>
                  <td>{p.seniority}</td>
                  <td className="num">{allocationOnDay(ix, p.id, today)}%</td>
                  <td>{nextEnd ? `assignment ends ${nextEnd}` : 'on the bench'}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {people.length === 0 && <Empty>Nobody matches these filters.</Empty>}
      </div>
    </>
  );
}
