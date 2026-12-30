/**
 * Period, "break down by" and active filters of the leadership dashboards.
 * Everything lives in the URL, so a view can be shared and the back button works.
 */
import Link from 'next/link';
import { DIMENSIONS, groupLabel, type DimensionKey, type Filters } from '@/services/dimensions';
import { periodPresets } from '@/services/period';
import { href } from '@/lib/format';
import { Collapse } from './Collapse';
import type { Index } from '@/domain/index';
import type { Period } from '@/domain/types';

interface Props {
  ix: Index;
  basePath: string;
  period: Period;
  dimension: DimensionKey;
  filters: Filters;
}

export function FilterBar({ ix, basePath, period, dimension, filters }: Props) {
  const present = periodPresets(ix.snapshot.today);
  const filterParams = Object.fromEntries(Object.entries(filters).map(([k, v]) => [`f_${k}`, v]));
  const url = (over: Record<string, string | undefined>) =>
    href(basePath, { from: period.start, to: period.end, dim: dimension, ...filterParams, ...over });

  return (
    <Collapse active={Object.keys(filters).length}>
      <div className="chips">
        <span className="small muted">Period</span>
        {present.map((p) => (
          <Link key={p.label} href={url({ from: p.start, to: p.end })} className={`chip ${p.start === period.start && p.end === period.end ? 'on' : ''}`}>{p.label}</Link>
        ))}
        <form action={basePath} className="row" style={{ gap: 4 }}>
          <input type="date" name="from" defaultValue={period.start} />
          <input type="date" name="to" defaultValue={period.end} />
          <input type="hidden" name="dim" value={dimension} />
          {Object.entries(filterParams).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
          <button className="btn small" type="submit">Apply</button>
        </form>
      </div>
      <div className="chips">
        <span className="small muted">Break down by</span>
        {DIMENSIONS.map((d) => (
          <Link key={d.key} href={url({ dim: d.key })} className={`chip ${d.key === dimension ? 'on' : ''}`}>{d.label}</Link>
        ))}
      </div>
      {Object.keys(filters).length > 0 && (
        <div className="chips">
          <span className="small muted">Filtered on</span>
          {Object.entries(filters).map(([k, v]) => (
            <Link key={k} href={url({ [`f_${k}`]: undefined })} className="chip filter on">
              {DIMENSIONS.find((d) => d.key === k)?.label}: {groupLabel(ix, k as DimensionKey, v as string)}
            </Link>
          ))}
          <Link href={href(basePath, { from: period.start, to: period.end, dim: dimension })} className="chip">Clear all</Link>
        </div>
      )}
    </Collapse>
  );
}

/** Link that drills into a row: adds a filter and moves to the suggested next breakdown. */
export function drillHref(basePath: string, period: Period, dimension: DimensionKey, filters: Filters, value: string, next: DimensionKey): string {
  const filterParams = Object.fromEntries(Object.entries({ ...filters, [dimension]: value }).map(([k, v]) => [`f_${k}`, v]));
  return href(basePath, { from: period.start, to: period.end, dim: next, ...filterParams });
}
