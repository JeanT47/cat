import Link from 'next/link';
import { Bar, Kpi, PageTitle, Sparkline, StatusBadge } from '@/components/ui';
import { StaffingChart } from '@/components/Charts';
import { FilterBar, drillHref } from '@/components/FilterBar';
import { LeadershipTabs } from '@/components/LeadershipTabs';
import { getIndex } from '@/db/repository';
import { flatten, num, pct } from '@/lib/format';
import { requireRole } from '@/lib/session';
import { alertsFor } from '@/services/alerts';
import { dimensionOf, nextDimension, parseFilters } from '@/services/dimensions';
import { parsePeriod } from '@/services/period';
import { buildStaffingView } from '@/services/staffing-view';

export default async function LeadershipStaffing({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const viewer = await requireRole('leadership');
  const params = flatten(await searchParams);
  const ix = getIndex();
  const period = parsePeriod(params, ix.snapshot.today);
  const dimension = dimensionOf(params.dim ?? 'location').key;
  const filters = parseFilters(params);
  const view = buildStaffingView(ix, { period, dimension, filters });

  const active = ix.snapshot.assignments.filter((a) => a.start <= ix.snapshot.today && a.end >= ix.snapshot.today).length;
  const weak = [...alertsFor(viewer), ...alertsFor(viewer, 'hidden')].filter((a) => a.ruleId === 'weak-match').length;
  const base = '/leadership/staffing';

  return (
    <>
      <PageTitle title="Staffing" sub="How well people are staffed, and where it does not work." />
      <LeadershipTabs active="staffing" />
      <FilterBar ix={ix} basePath={base} period={period} dimension={dimension} filters={filters} />

      <div className="grid cols-4" style={{ marginBottom: 14 }}>
        <Kpi label="Staffing rate" value={pct(view.totals.rate)} sub={`${view.totals.people} people in this view`} />
        <Kpi label="Bench" value={`${num(view.totals.benchDays)} days`} sub="Available days with no assignment" />
        <Kpi label="Roles without a person" value={num(view.totals.unfilledRoles)} sub="On signed deals in the period" />
        <Kpi label="Weak matches" value={pct(active ? weak / active : 0)} sub={`${weak} of ${active} active assignments`} />
      </div>

      <div className="grid cols-main">
        <div className="card">
          <h2>{view.metricLabel} by {dimensionOf(dimension).label.toLowerCase()}</h2>
          <div className="crumbs">Click a row to drill down into it.</div>
          <table>
            <thead>
              <tr>
                <th>{dimensionOf(dimension).label}</th>
                <th className="num">{dimensionOf(dimension).kind === 'people' ? 'People' : 'Deals'}</th>
                <th>{view.metricLabel}</th>
                <th className="num">Target</th>
                <th className="num">Gap</th>
                <th className="num">Forecast</th>
                <th>Trend</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {view.rows.map((r) => (
                <tr key={r.value} className="click">
                  <td><Link href={drillHref(base, period, dimension, filters, r.value, nextDimension(dimension, filters))}><b>{r.label}</b></Link></td>
                  <td className="num">{r.count}</td>
                  <td><div className="row" style={{ gap: 8 }}><span style={{ width: 38 }}>{pct(r.rate)}</span><Bar value={r.rate} target={r.target} /></div></td>
                  <td className="num">{r.target === undefined ? '-' : pct(r.target)}</td>
                  <td className="num">{r.gapPoints === undefined ? '-' : `${r.gapPoints > 0 ? '+' : ''}${r.gapPoints.toFixed(0)} pts`}</td>
                  <td className="num">{r.forecast === null ? '-' : pct(r.forecast)}</td>
                  <td><Sparkline values={r.trend} /></td>
                  <td><StatusBadge status={r.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
          {dimensionOf(dimension).kind === 'deal' && (
            <p className="small muted">For client dimensions, the figure is the share of the roles asked by these deals that have a person assigned.</p>
          )}
        </div>

        <div className="card">
          <h2>What is not working</h2>
          {view.problems.length === 0 && <p className="muted">Nothing stands out in this view.</p>}
          <div className="list">
            {view.problems.map((p) => (
              <div key={p.label}><b>{p.label}</b><div className="small muted">{p.detail}</div></div>
            ))}
          </div>
          <p className="small"><Link href="/alerts" className="chip">Open all alerts</Link></p>
        </div>
      </div>

      <div className="card" style={{ marginTop: 14 }}>
        <h2>Staffing rate over time</h2>
        <div className="small muted">13 weeks back and 13 weeks ahead. Signed only is what is certain; with pipeline adds the weighted chances of deals still being sold.</div>
        <StaffingChart data={view.timeline} today={ix.snapshot.today} />
      </div>
    </>
  );
}
