import Link from 'next/link';
import { Kpi, PageTitle } from '@/components/ui';
import { RevenueChart } from '@/components/Charts';
import { FilterBar, drillHref } from '@/components/FilterBar';
import { LeadershipTabs } from '@/components/LeadershipTabs';
import { getIndex } from '@/db/repository';
import { flatten, num, pct, usd } from '@/lib/format';
import { requireRole } from '@/lib/session';
import { dimensionOf, nextDimension, parseFilters } from '@/services/dimensions';
import { parsePeriod } from '@/services/period';
import { buildRevenueView } from '@/services/revenue-view';

export default async function LeadershipRevenue({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireRole('leadership');
  const params = flatten(await searchParams);
  const ix = getIndex();
  const period = parsePeriod(params, ix.snapshot.today);
  const dimension = dimensionOf(params.dim ?? 'location').key;
  const filters = parseFilters(params);
  const view = buildRevenueView(ix, { period, dimension, filters });
  const base = '/leadership/revenue';

  return (
    <>
      <PageTitle title="Revenue" sub="Volume (days) and value (dollars): what we sell and deliver, and where it does not work." />
      <LeadershipTabs active="revenue" />
      <FilterBar ix={ix} basePath={base} period={period} dimension={dimension} filters={filters} />

      <div className="grid cols-4" style={{ marginBottom: 14 }}>
        <Kpi label="Revenue recognised" value={usd(view.totals.revenue)} sub={`${num(view.totals.days)} days delivered`} />
        <Kpi label="Average daily rate" value={usd(view.totals.avgRate)} sub="Revenue per day delivered" />
        <Kpi label="Margin" value={pct(view.totals.marginPct)} sub="Revenue minus the cost of days delivered" />
        <Kpi label="Backlog and pipeline" value={usd(view.totals.backlog)} sub={`Signed to deliver. Weighted pipeline ${usd(view.totals.weightedPipeline)}`} />
      </div>

      <div className="grid cols-main">
        <div className="card">
          <h2>Revenue by {dimensionOf(dimension).label.toLowerCase()}</h2>
          <div className="crumbs">Click a row to drill down. Targets and the volume / rate split are shown for locations.</div>
          <table>
            <thead>
              <tr>
                <th>{dimensionOf(dimension).label}</th>
                <th className="num">Revenue</th>
                <th className="num">Days</th>
                <th className="num">Avg rate</th>
                <th className="num">Margin</th>
                <th className="num">Target</th>
                <th className="num">Gap</th>
                <th className="num">Of which volume</th>
                <th className="num">Of which rate</th>
              </tr>
            </thead>
            <tbody>
              {view.rows.map((r) => (
                <tr key={r.value} className="click">
                  <td><Link href={drillHref(base, period, dimension, filters, r.value, nextDimension(dimension, filters))}><b>{r.label}</b></Link></td>
                  <td className="num">{usd(r.revenue)}</td>
                  <td className="num">{num(r.days)}</td>
                  <td className="num">{usd(r.avgRate)}</td>
                  <td className="num">{pct(r.marginPct)}</td>
                  <td className="num">{r.targetRevenue === undefined ? '-' : usd(r.targetRevenue)}</td>
                  <td className="num" style={{ color: r.gap !== undefined && r.gap < 0 ? 'var(--bad)' : undefined }}>{r.gap === undefined ? '-' : usd(r.gap)}</td>
                  <td className="num">{r.variance ? usd(r.variance.volumeEffect) : '-'}</td>
                  <td className="num">{r.variance ? usd(r.variance.rateEffect) : '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="card">
          <h2>What is not working</h2>
          {view.problems.length === 0 && <p className="muted">Nothing stands out in this view.</p>}
          <div className="list">
            {view.problems.map((p) => (
              <div key={p.label}><b>{p.label}</b><div className="small muted">{p.detail}</div></div>
            ))}
          </div>
        </div>
      </div>

      <div className="card" style={{ marginTop: 14 }}>
        <h2>Monthly revenue</h2>
        <div className="small muted">Delivered so far, signed work still to deliver, and the weighted pipeline, against the target prorated by month.</div>
        <RevenueChart data={view.monthly} />
      </div>
    </>
  );
}
