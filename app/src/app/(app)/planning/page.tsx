import Link from 'next/link';
import { PageTitle } from '@/components/ui';
import { PlanningTimeline, type PlanningInitial } from '@/components/PlanningTimeline';
import { getIndex } from '@/db/repository';
import { flatten, href } from '@/lib/format';
import { requireRole } from '@/lib/session';
import { buildPlanning, slimPlanning } from '@/services/planning-view';

/** Planning of the people of a location (or of all locations for Leadership): who starts and who finishes. */
export default async function PlanningPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const viewer = await requireRole('staffing_manager', 'leadership');
  const params = flatten(await searchParams);
  const ix = getIndex();

  // A staffing manager only sees his own location; Leadership picks one or all.
  const asked = params.location;
  const locationId = viewer.role === 'staffing_manager'
    ? (viewer.locationId as string)
    : asked && ix.location.has(asked) ? asked : 'all';
  const referenceId = viewer.role === 'staffing_manager' ? (viewer.locationId as string) : locationId === 'all' ? 'paris' : locationId;
  const view = buildPlanning(ix, locationId, referenceId);
  const initial: PlanningInitial = {
    q: params.q, client: params.client, fn: params.fn, skill: params.skill, level: params.level, focus: params.focus,
    group: params.group, color: params.color, from: params.from, to: params.to, free: params.free, mode: params.mode,
  };
  const place = locationId === 'all' ? 'All locations' : ix.location.get(locationId)?.name;

  return (
    <>
      <PageTitle title={`Planning: ${place}`} sub="Who starts and who finishes. The people with the soonest start or end come first. Click a bar to open the deal." />
      {viewer.role === 'leadership' && (
        <div className="chips">
          <span className="small muted">Location</span>
          <Link href={href('/planning', {})} className={`chip ${locationId === 'all' ? 'on' : ''}`}>All</Link>
          {ix.snapshot.locations.map((l) => (
            <Link key={l.id} href={href('/planning', { location: l.id })} className={`chip ${l.id === locationId ? 'on' : ''}`}>{l.name}</Link>
          ))}
        </div>
      )}
      <PlanningTimeline data={slimPlanning(view)} initial={initial} />
    </>
  );
}
