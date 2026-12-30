import Link from 'next/link';
import { Empty, PageTitle } from '@/components/ui';
import { requireRole } from '@/lib/session';
import { answerCounts, dealsToMatch } from '@/services/matching';

/** Deals with roles to fill: pick one and answer Go or No go on its candidates. */
export default async function MatchingPage() {
  const viewer = await requireRole('staffing_manager', 'leadership');
  const deals = dealsToMatch(viewer);
  const { go, noGo } = answerCounts();
  return (
    <>
      <PageTitle title="Matching" sub="Pick a deal. For each open role you see its best candidates one by one: Go puts the person on the role, No go shows the next one." />
      {deals.length === 0 ? <div className="card"><Empty>No signed deal has an open role right now.</Empty></div> : (
        <div className="grid cols-2">
          {deals.map((d) => (
            <Link key={d.id} href={`/matching/${d.id}`} className="card" style={{ display: 'block' }}>
              <b>{d.name}</b>
              <div className="small muted">{d.openRoles} open {d.openRoles === 1 ? 'role' : 'roles'} · starts {d.start}</div>
            </Link>
          ))}
        </div>
      )}
      {go + noGo > 0 && <p className="small muted" style={{ marginTop: 14 }}>{go + noGo} answers kept so far ({go} Go, {noGo} No go). They will help the tool learn what you look for.</p>}
    </>
  );
}
