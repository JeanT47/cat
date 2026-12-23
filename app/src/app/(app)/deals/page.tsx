import Link from 'next/link';
import { Empty, PageTitle, NameLink } from '@/components/ui';
import { getIndex } from '@/db/repository';
import { flatten, href, usd } from '@/lib/format';
import { getViewer } from '@/lib/session';
import { makeLinker } from '@/services/links';
import { canSeeDealValue, visibleDeals } from '@/services/rights';

const GROUPS: { key: string; label: string; statuses: string[] }[] = [
  { key: 'active', label: 'Active', statuses: ['active'] },
  { key: 'signed', label: 'Signed, not started', statuses: ['signed'] },
  { key: 'pipeline', label: 'Pipeline', statuses: ['lead', 'proposal', 'negotiation'] },
  { key: 'completed', label: 'Completed', statuses: ['completed'] },
  { key: 'lost', label: 'Lost', statuses: ['lost'] },
];

export default async function DealsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const viewer = await getViewer();
  const params = flatten(await searchParams);
  const ix = getIndex();
  const links = makeLinker(ix, viewer);
  const group = GROUPS.find((g) => g.key === params.group) ?? GROUPS[0];
  const q = (params.q ?? '').toLowerCase();
  const deals = visibleDeals(ix, viewer)
    .filter((d) => group.statuses.includes(d.status))
    .filter((d) => !q || d.name.toLowerCase().includes(q))
    .sort((a, b) => a.start.localeCompare(b.start))
    .slice(0, 80);

  return (
    <>
      <PageTitle title={viewer.role === 'account_lead' ? 'My deals' : 'Deals and pipeline'} sub="Click a deal to see its roles, people, and to prepare staffing." />
      <div className="chips">
        {GROUPS.map((g) => <Link key={g.key} href={href('/deals', { group: g.key, q: params.q })} className={`chip ${g.key === group.key ? 'on' : ''}`}>{g.label}</Link>)}
        <form action="/deals" className="row" style={{ gap: 4 }}>
          <input type="hidden" name="group" value={group.key} />
          <input name="q" placeholder="Search a deal" defaultValue={params.q} />
          <button className="btn small">Search</button>
        </form>
      </div>
      <div className="card">
        <table>
          <thead><tr><th>Deal</th><th>Client</th><th>Status</th><th>Start</th><th>End</th><th>Mode</th><th className="num">Roles</th><th className="num">Unfilled</th>{viewer.role !== 'staffing_manager' && <th className="num">Value</th>}</tr></thead>
          <tbody>
            {deals.map((d) => {
              const roles = ix.rolesByDeal.get(d.id) ?? [];
              const unfilled = roles.filter((r) => (ix.assignmentsByRole.get(r.id) ?? []).length === 0).length;
              return (
                <tr key={d.id} className="click">
                  <td><Link href={`/deals/${d.id}`}><b>{d.name}</b></Link></td>
                  <td className="small"><NameLink href={links.client(d.clientId)} bold={false}>{ix.client.get(d.clientId)?.name}</NameLink></td>
                  <td>{d.status}{d.probability < 1 ? ` (${Math.round(d.probability * 100)}%)` : ''}</td>
                  <td>{d.start}</td><td>{d.end}</td><td>{d.mode}</td>
                  <td className="num">{roles.length}</td>
                  <td className="num">{d.status === 'lost' || d.status === 'completed' ? '' : unfilled}</td>
                  {viewer.role !== 'staffing_manager' && <td className="num">{canSeeDealValue(viewer, d) ? usd(d.valueUsd) : ''}</td>}
                </tr>
              );
            })}
          </tbody>
        </table>
        {deals.length === 0 && <Empty>No deal in this group{params.q ? ' matches your search' : ''}.</Empty>}
      </div>
    </>
  );
}
