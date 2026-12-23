import { ForecastChart } from '@/components/Charts';
import { LeadershipTabs } from '@/components/LeadershipTabs';
import { Kpi, PageTitle } from '@/components/ui';
import { getIndex } from '@/db/repository';
import { num, pct } from '@/lib/format';
import { requireRole } from '@/lib/session';
import { getDemandForecast, type HiringRow } from '@/services/demand-forecast';

const RELIABILITY = {
  low: { cls: 'bad', text: 'Low reliability' },
  medium: { cls: 'warn', text: 'Medium reliability' },
  good: { cls: 'ok', text: 'Good reliability' },
} as const;

function HiringTable({ title, firstColumn, rows }: { title: string; firstColumn: string; rows: HiringRow[] }) {
  const quarters = rows[0]?.quarters.map((q) => q.label) ?? [];
  return (
    <div className="card" style={{ marginBottom: 14 }}>
      <h2>{title}</h2>
      <div style={{ overflowX: 'auto' }}>
        <table>
          <thead>
            <tr>
              <th>{firstColumn}</th>
              <th className="num">People today (FTE)</th>
              {quarters.map((q) => <th key={q} className="num">{q}</th>)}
              <th className="num">Peak over the year</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.key}>
                <td><b>{r.label}</b></td>
                <td className="num">{num(r.capacity)}</td>
                {r.quarters.map((q) => <td key={q.label} className="num">{q.hires} <span className="muted">({q.hiresHigh})</span></td>)}
                <td className="num"><b>{r.peakHires}</b> <span className="muted">({r.peakHiresHigh})</span></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default async function LeadershipForecast() {
  await requireRole('leadership');
  const ix = getIndex();
  const f = await getDemandForecast(ix);
  const known = f.points.map((p) => ({ ...p, known: p.signed === undefined ? undefined : p.signed + (p.pipeline ?? 0) }));
  const now = f.points.find((p) => p.signed !== undefined);
  const end = f.points[f.points.length - 1];
  const months = Math.round(f.historyWeeks / 4.33);
  const reliability = RELIABILITY[f.reliability];
  const gap = end?.median !== undefined && end.signed !== undefined ? end.median - end.signed - (end.pipeline ?? 0) : 0;

  return (
    <>
      <PageTitle title="Forecast" sub="Demand for the next 12 months and the hires to anticipate. Signed deals are exact; the model only predicts what is not in the pipe yet." />
      <LeadershipTabs active="forecast" />

      <div className="card" style={{ marginBottom: 14 }}>
        <span className={`badge ${reliability.cls}`}>{reliability.text}</span>{' '}
        Indicative only: based on {f.historyWeeks} weeks ({months} months) of history. Model: <b>{f.modelName}</b>.
        {f.backtest ? (
          <div className="crumbs">
            Replaying the past ({f.backtest.origins} test dates, {f.backtest.horizon} weeks ahead): the model is off by {pct(f.backtest.error)} on average,
            against {pct(f.backtest.naiveError)} for &quot;repeat the last value&quot;. The shaded band held the real value {pct(f.backtest.coverage)} of the time (80% is the aim).
            {f.backtest.error >= f.backtest.naiveError && ' This model does not beat the simple reference yet: read the signed demand first.'}
          </div>
        ) : <div className="crumbs">Not enough history to replay the past, so the accuracy of this model is unknown.</div>}
      </div>

      <div className="grid cols-4" style={{ marginBottom: 14 }}>
        <Kpi label="Hires to anticipate" value={f.overall.peakHires} sub={`Peak over 12 months; ${f.overall.peakHiresHigh} in the high case`} />
        <Kpi label="Demand now" value={`${num(now?.signed ?? 0)} FTE`} sub="Signed deals this week" />
        <Kpi label="Demand in 12 months" value={`${num(end?.median ?? 0)} FTE`} sub={`Model; only ${num(end?.signed ?? 0)} signed today`} />
        <Kpi label="Not in the pipe yet" value={`${num(Math.max(0, gap))} FTE`} sub="Expected in 12 months on top of signed and weighted pipeline" />
      </div>

      <div className="card" style={{ marginBottom: 14 }}>
        <h2>Demand in FTE, last year and next 12 months</h2>
        <div className="crumbs">One FTE is one person working full time for the client. Left of &quot;today&quot;: what happened. Right: signed commitments, with the model&apos;s forecast and its 80% band.</div>
        <ForecastChart data={known} today={f.today} />
      </div>

      <HiringTable title="Hires to anticipate: whole company" firstColumn="Scope" rows={[f.overall]} />
      <HiringTable title="By skill domain" firstColumn="Skill domain" rows={f.bySkillDomain} />
      <HiringTable title="By location" firstColumn="Location" rows={f.byLocation} />

      <div className="card">
        <h2>How to read the hiring tables</h2>
        <ul>
          <li>Each cell is the number of people to have in place on top of today&apos;s team, median case, with the high case in brackets. Counted at {pct(f.utilisation)} utilisation (the staffing-rate target).</li>
          <li>Today&apos;s team is assumed to stay: departures and already planned hires are not known to the tool yet.</li>
          <li>The whole-company line is the one to trust most. The splits below it are not additive: a person can serve another location remotely, and in the skill domain split a person counts only in their strongest domain.</li>
          <li>Forecasts never go below what is already signed or in the weighted pipeline.</li>
        </ul>
      </div>
    </>
  );
}
