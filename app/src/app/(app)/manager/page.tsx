import Link from 'next/link';
import { Empty, Kpi, NameLink, PageTitle } from '@/components/ui';
import { StaffingChart } from '@/components/Charts';
import { getIndex } from '@/db/repository';
import { flatten, href, pct } from '@/lib/format';
import { requireRole } from '@/lib/session';
import { alertsFor } from '@/services/alerts';
import { makeLinker } from '@/services/links';
import { buildManagerView } from '@/services/manager-view';
import { PrepareStaffingButton } from '@/components/PrepareStaffingButton';

export default async function ManagerHome({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const viewer = await requireRole('staffing_manager', 'leadership');
  const params = flatten(await searchParams);
  const ix = getIndex();
  const locationId = viewer.role === 'staffing_manager' ? (viewer.locationId as string) : (params.location ?? 'paris');
  const view = buildManagerView(ix, locationId);
  const location = ix.location.get(locationId);
  const links = makeLinker(ix, viewer);
  const benchPlanning = links.planning({ location: locationId, focus: 'free' });
  const endingPlanning = links.planning({ location: locationId, focus: 'ending' });
  const topAlerts = alertsFor(viewer).filter((a) => !a.locationId || a.locationId === locationId).slice(0, 5);

  return (
    <>
      <PageTitle title={`${location?.name}: opportunities and forecast`} sub="What is about to happen in this location and what to do about it." />
      {viewer.role === 'leadership' && (
        <div className="chips">
          <span className="small muted">Location</span>
          {ix.snapshot.locations.map((l) => (
            <Link key={l.id} href={href('/manager', { location: l.id })} className={`chip ${l.id === locationId ? 'on' : ''}`}>{l.name}</Link>
          ))}
        </div>
      )}

      <div className="grid cols-4" style={{ marginBottom: 14 }}>
        <Kpi label="People" value={view.counts.total} sub="In this location" />
        <Kpi label="Staffed" value={view.counts.staffed} sub={`${pct(view.counts.staffed / view.counts.total)} fully allocated today`} />
        <Kpi label="Partly staffed" value={view.counts.partly} sub="Some capacity left" />
        <Kpi label="On the bench" value={view.counts.bench} sub="Nothing assigned today" />
      </div>

      <div className="grid cols-main">
        <div className="card">
          <h2>Opportunities needing people</h2>
          <div className="small muted">Signed deals with empty roles and pipeline deals starting within 13 weeks, with the best matches from this location.</div>
          <table>
            <thead><tr><th>Deal</th><th>Stage</th><th>Start</th><th>Open roles and best candidates</th><th /></tr></thead>
            <tbody>
              {view.opportunities.map((o) => (
                <tr key={o.deal.id}>
                  <td><Link href={`/deals/${o.deal.id}`}><b>{o.deal.name}</b></Link><div className="small muted">{o.openCount} open role{o.openCount > 1 ? 's' : ''}</div></td>
                  <td>{o.deal.status}{o.deal.probability < 1 ? ` (${Math.round(o.deal.probability * 100)}%)` : ''}</td>
                  <td>{o.deal.start}</td>
                  <td>
                    {o.openRoles.map((r) => (
                      <div key={r.role.id} className="small">
                        <b>{r.role.seniority} {r.skillName}</b>:{' '}
                        {r.candidates.length ? r.candidates.map((c, i) => <span key={c.person.id}>{i > 0 && ', '}<NameLink href={links.person(c.person.id)} bold={false}>{c.person.name}</NameLink> ({c.match.total})</span>) : <span className="muted">nobody free here</span>}
                      </div>
                    ))}
                  </td>
                  <td>
                    <div className="row">
                      <PrepareStaffingButton dealId={o.deal.id} />
                      <Link className="btn small" href={href('/outbox/new', { deal: o.deal.id })}>Draft email</Link>
                      <Link className="btn small" href={`/deals/${o.deal.id}#request`}>Request other location</Link>
                    </div>
                  </td>
                </tr>
              ))}
              {view.opportunities.length === 0 && <tr><td colSpan={5} className="muted">No open opportunity matches this location right now.</td></tr>}
            </tbody>
          </table>
        </div>

        <div className="grid">
          <div className="card">
            <div className="row" style={{ justifyContent: 'space-between' }}>
              <h2>Roll-offs in the next 90 days</h2>
              {endingPlanning && <Link className="btn small" href={endingPlanning}>See in planning</Link>}
            </div>
            <div className="list">
              {view.rollOffs.slice(0, 8).map((r) => (
                <div key={r.deal.id}>
                  <Link href={`/deals/${r.deal.id}`}><b>{r.deal.name}</b></Link>
                  <div className="small muted">Ends {r.end}. {r.people.length} people here. Extension chance {Math.round(r.extensionProbability * 100)}%, about {r.expectedBench} back on the bench.</div>
                </div>
              ))}
              {view.rollOffs.length === 0 && <Empty>No contract ends in the next 90 days.</Empty>}
            </div>
          </div>
          <div className="card">
            <h2>Top alerts</h2>
            <div className="list">
              {topAlerts.map((a) => <div key={a.key}><Link href="/alerts"><b>{a.title}</b></Link></div>)}
              {topAlerts.length === 0 && <Empty>Nothing needs attention.</Empty>}
            </div>
          </div>
        </div>
      </div>

      <div className="grid cols-main" style={{ marginTop: 14 }}>
        <div className="card">
          <h2>Forecast: staffing rate, next 26 weeks</h2>
          <div className="small muted">Signed only, and with the weighted pipeline that could fill the bench.</div>
          <StaffingChart data={view.forecast} today={ix.snapshot.today} />
        </div>
        <div className="card">
          <div className="row" style={{ justifyContent: 'space-between' }}>
            <h2>Bench today</h2>
            {benchPlanning && <Link className="btn small" href={benchPlanning}>See in planning</Link>}
          </div>
          <div className="small muted">{view.benchBySeniority.map((b) => `${b.seniority} ${b.people}`).join(' · ')}</div>
          <div className="list" style={{ maxHeight: 280, overflow: 'auto' }}>
            {view.bench.length === 0 && <Empty>Everybody is staffed.</Empty>}
            {view.bench.slice(0, 25).map((b) => (
              <div key={b.person.id}>
                <NameLink href={links.person(b.person.id)}>{b.person.name}</NameLink>
                <div className="small muted">{b.person.fn}, {b.person.seniority}. {b.allocationToday > 0 ? `${b.allocationToday}% allocated until ${b.freeFrom}` : 'Free now'}</div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="card" style={{ marginTop: 14 }}>
        <h2>Starts and ends per week</h2>
        <table>
          <thead><tr><th>Week of</th>{view.weeks.map((w) => <th key={w.week} className="num">{w.week.slice(5)}</th>)}</tr></thead>
          <tbody>
            <tr><td>Assignments starting</td>{view.weeks.map((w) => <td key={w.week} className="num">{w.starts || ''}</td>)}</tr>
            <tr><td>Assignments ending</td>{view.weeks.map((w) => <td key={w.week} className="num">{w.ends || ''}</td>)}</tr>
          </tbody>
        </table>
      </div>
    </>
  );
}
