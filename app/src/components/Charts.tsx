'use client';

/** Charts of the leadership dashboards (Recharts). Colours: orange = actual, dark = target, dashed = forecast. */
import {
  Area, Bar, CartesianGrid, ComposedChart, Legend, Line, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';

const ORANGE = '#e8650a';
const ORANGE_LIGHT = '#f6b786';
const DARK = '#211b16';
const GREY = '#c9bfb3';

export interface StaffingPoint { week: string; signed: number; withPipeline: number; target?: number }

export function StaffingChart({ data, today }: { data: StaffingPoint[]; today: string }) {
  const todayWeek = [...data].reverse().find((d) => d.week <= today)?.week;
  return (
    <ResponsiveContainer width="100%" height={260}>
      <ComposedChart data={data.map((d) => ({ ...d, signed: pct(d.signed), withPipeline: pct(d.withPipeline), target: d.target === undefined ? undefined : pct(d.target) }))}>
        <CartesianGrid stroke="#eee6dc" vertical={false} />
        <XAxis dataKey="week" tick={{ fontSize: 11 }} tickFormatter={(w: string) => w.slice(5)} interval={3} />
        <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} unit="%" width={42} />
        <Tooltip formatter={(v: number) => `${v}%`} />
        <Legend />
        {todayWeek && <ReferenceLine x={todayWeek} stroke={GREY} label={{ value: 'today', fontSize: 11 }} />}
        <Line isAnimationActive={false} name="Signed only" dataKey="signed" stroke={ORANGE} strokeWidth={2.4} dot={false} />
        <Line isAnimationActive={false} name="Signed + weighted pipeline" dataKey="withPipeline" stroke={ORANGE} strokeWidth={2} strokeDasharray="5 4" dot={false} />
        <Line isAnimationActive={false} name="Target" dataKey="target" stroke={DARK} strokeWidth={1.5} dot={false} />
      </ComposedChart>
    </ResponsiveContainer>
  );
}

export interface RevenuePoint { label: string; actual: number; signedFuture: number; pipeline: number; target?: number }

export function RevenueChart({ data }: { data: RevenuePoint[] }) {
  return (
    <ResponsiveContainer width="100%" height={280}>
      <ComposedChart data={data.map((d) => ({ ...d, actual: millions(d.actual), signedFuture: millions(d.signedFuture), pipeline: millions(d.pipeline), target: d.target === undefined ? undefined : millions(d.target) }))}>
        <CartesianGrid stroke="#eee6dc" vertical={false} />
        <XAxis dataKey="label" tick={{ fontSize: 11 }} />
        <YAxis tick={{ fontSize: 11 }} unit="M" width={46} />
        <Tooltip formatter={(v: number) => `$${v}M`} />
        <Legend />
        <Bar isAnimationActive={false} name="Delivered" dataKey="actual" stackId="r" fill={ORANGE} />
        <Bar isAnimationActive={false} name="Signed, to deliver" dataKey="signedFuture" stackId="r" fill={ORANGE_LIGHT} />
        <Bar isAnimationActive={false} name="Weighted pipeline" dataKey="pipeline" stackId="r" fill={GREY} />
        <Line isAnimationActive={false} name="Target" dataKey="target" stroke={DARK} strokeWidth={1.8} dot={false} />
      </ComposedChart>
    </ResponsiveContainer>
  );
}

const pct = (x: number) => Math.round(x * 1000) / 10;
const millions = (x: number) => Math.round(x / 1e5) / 10;

export interface ForecastChartPoint {
  week: string;
  actual?: number;
  signed?: number;
  /** Signed plus weighted pipeline. */
  known?: number;
  median?: number;
  lower?: number;
  upper?: number;
}

/** Demand in FTE: what happened, what is signed, and the model's year ahead with its band. */
export function ForecastChart({ data, today }: { data: ForecastChartPoint[]; today: string }) {
  const rows = data.map((d) => ({
    ...d,
    // A band is drawn as a transparent base up to the low value and a light area for the width above it.
    bandBase: d.lower === undefined ? undefined : round(d.lower),
    bandWidth: d.lower === undefined || d.upper === undefined ? undefined : round(d.upper - d.lower),
  }));
  const todayWeek = [...data].reverse().find((d) => d.week <= today)?.week;
  return (
    <ResponsiveContainer width="100%" height={300}>
      <ComposedChart data={rows}>
        <CartesianGrid stroke="#eee6dc" vertical={false} />
        <XAxis dataKey="week" tick={{ fontSize: 11 }} tickFormatter={(w: string) => w.slice(2, 7)} interval={7} />
        <YAxis tick={{ fontSize: 11 }} width={46} />
        <Tooltip formatter={(v: number, name: string) => [`${round(v)} FTE`, LEGEND[name] ?? name]} />
        <Legend formatter={(name: string) => LEGEND[name] ?? name} />
        {todayWeek && <ReferenceLine x={todayWeek} stroke={GREY} label={{ value: 'today', fontSize: 11 }} />}
        <Area isAnimationActive={false} dataKey="bandBase" stackId="band" stroke="none" fill="transparent" legendType="none" tooltipType="none" />
        <Area isAnimationActive={false} name="bandWidth" dataKey="bandWidth" stackId="band" stroke="none" fill={ORANGE_LIGHT} fillOpacity={0.45} legendType="none" />
        <Line isAnimationActive={false} name="actual" dataKey="actual" stroke={ORANGE} strokeWidth={2.4} dot={false} />
        <Line isAnimationActive={false} name="signed" dataKey="signed" stroke={DARK} strokeWidth={1.8} dot={false} />
        <Line isAnimationActive={false} name="known" dataKey="known" stroke={DARK} strokeWidth={1.6} strokeDasharray="5 4" dot={false} />
        <Line isAnimationActive={false} name="median" dataKey="median" stroke={ORANGE} strokeWidth={2} strokeDasharray="5 4" dot={false} />
      </ComposedChart>
    </ResponsiveContainer>
  );
}

const LEGEND: Record<string, string> = {
  actual: 'Demand so far', signed: 'Signed', known: 'Signed + weighted pipeline', median: 'Model forecast (80% band shaded)', bandWidth: 'Width of the band',
};
const round = (x: number) => Math.round(x * 10) / 10;
