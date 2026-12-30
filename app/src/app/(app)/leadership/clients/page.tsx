import Link from 'next/link';
import { Collapse } from '@/components/Collapse';
import { Kpi, PageTitle } from '@/components/ui';
import { getIndex } from '@/db/repository';
import { flatten, href, pct, usd } from '@/lib/format';
import { requireRole } from '@/lib/session';
import { buildLeadershipClients } from '@/services/leadership-clients';

const SORTS = [
  { key: 'revenue', label: 'Revenue' },
  { key: 'margin', label: 'Margin' },
  { key: 'open', label: 'Open roles' },
  { key: 'ending', label: 'Ending first' },
];

/** Clients of the company with revenue, margin and open roles; the lowest level Leadership drills down to. */
export default async function LeadershipClientsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireRole('leadership');
  const params = flatten(await searchParams);
  const ix = getIndex();
  const locationId = params.location && ix.location.has(params.location) ? params.location : null;
  const sort = SORTS.find((s) => s.key === params.sort)?.key ?? 'revenue';
  const view = buildLeadershipClients(ix, locationId);
  const clients = [...view.clients].sort((a, b) => {
    if (sort === 'margin') return a.marginPct - b.marginPct;
    if (sort === 'open') return b.openRoles - a.openRoles || b.revenue - a.revenue;
    if (sort === 'ending') return (a.nextEnd ?? '9999').localeCompare(b.nextEnd ?? '9999');
    return b.revenue - a.revenue;
  });
  const selected = clients.find((c) => c.id === params.client);
  const place = locationId ? ix.location.get(locationId)?.name : 'All locations';
  const link = (over: Record<string, string | undefined>) => href('/leadership/clients', { location: locationId ?? undefined, sort: sort === 'revenue' ? undefined : sort, client: params.client, ...over });

  return (
    <>
      <PageTitle title={`Clients: ${place}`} sub="Revenue of the last 12 months, margin and open roles per client. Click a client to see its deals." />
      <Collapse active={locationId ? 1 : 0}>
      <div className="chips">
        <span className="small muted">Location</span>
        <Link href={link({ location: undefined })} className={`chip ${!locationId ? 'on' : ''}`}>All</Link>
        {ix.snapshot.locations.map((l) => <Link key={l.id} href={link({ location: l.id })} className={`chip ${l.id === locationId ? 'on' : ''}`}>{l.name}</Link>)}
      </div>
      <div className="chips">
        <span className="small muted">Sort by</span>
        {SORTS.map((s) => <Link key={s.key} href={link({ sort: s.key === 'revenue' ? undefined : s.key })} className={`chip ${s.key === sort ? 'on' : ''}`}>{s.label}</Link>)}
      </div>
      </Collapse>
      <div className="grid cols-4" style={{ marginBottom: 14 }}>
        <Kpi label="Clients" value={clients.length} sub={`With deals in ${place}`} />
        <Kpi label="Revenue, 12 months" value={usd(view.totalRevenue)} sub="Signed deals" />
        <Kpi label="Open roles" value={clients.reduce((n, c) => n + c.openRoles, 0)} sub="On live signed deals" />
        <Kpi label="Clients above 10%" value={clients.filter((c) => c.share > 0.1).length} sub="Share of revenue" />
      </div>

      <div className="card">
        <table>
          <thead><tr><th>Client</th><th>Sector</th><th className="num">Revenue</th><th className="num">Share</th><th className="num">Margin</th><th className="num">Signed</th><th className="num">Pipeline</th><th className="num">Open roles</th><th>Next end</th></tr></thead>
          <tbody>
            {clients.map((c) => (
              <tr key={c.id} className={c.id === selected?.id ? 'click on' : 'click'}>
                <td><Link href={link({ client: c.id })}><b>{c.name}</b></Link><div className="small muted">{c.size} · {c.region}</div></td>
                <td>{c.sector}</td>
                <td className="num">{usd(c.revenue)}</td>
                <td className="num">{pct(c.share)}</td>
                <td className="num">{c.revenue > 0 ? pct(c.marginPct) : ''}</td>
                <td className="num">{c.signedDeals}</td>
                <td className="num">{c.pipelineDeals}</td>
                <td className="num">{c.openRoles || ''}</td>
                <td>{c.nextEnd ?? ''}</td>
              </tr>
            ))}
            {clients.length === 0 && <tr><td colSpan={9} className="muted">No client here.</td></tr>}
          </tbody>
        </table>
      </div>

      {selected && (
        <div className="card" style={{ marginTop: 14 }} id="client">
          <h2>{selected.name}: deals</h2>
          <table>
            <thead><tr><th>Deal</th><th>Status</th><th>Start</th><th>End</th><th className="num">Roles</th><th className="num">Open</th><th className="num">Revenue, 12 months</th></tr></thead>
            <tbody>
              {selected.deals.map((d) => (
                <tr key={d.id} className="click">
                  <td><Link href={`/deals/${d.id}`}><b>{d.name}</b></Link></td>
                  <td>{d.status}</td><td>{d.start}</td><td>{d.end}</td>
                  <td className="num">{d.roles}</td><td className="num">{d.openRoles || ''}</td>
                  <td className="num">{d.revenue > 0 ? usd(d.revenue) : ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
