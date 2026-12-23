import { Empty, NameLink, PageTitle, StateBadge } from '@/components/ui';
import { RequestDecision } from '@/components/RequestDecision';
import { getIndex } from '@/db/repository';
import { listRequests } from '@/db/store';
import { getViewer } from '@/lib/session';
import { makeLinker } from '@/services/links';

export default async function RequestsPage() {
  const viewer = await getViewer();
  const ix = getIndex();
  const links = makeLinker(ix, viewer);
  const userName = (id: string) => ix.snapshot.users.find((u) => u.id === id)?.name ?? id;
  const requests = listRequests().filter((r) => {
    if (viewer.role === 'leadership') return true;
    if (viewer.role === 'staffing_manager') return r.locationId === viewer.locationId || r.requestedBy === viewer.userId;
    return r.requestedBy === viewer.userId;
  });

  return (
    <>
      <PageTitle title="Staffing requests" sub={viewer.role === 'account_lead' ? 'Your requests for more staffing. A staffing manager accepts or refuses each one.' : "When a deal needs people from another location, the request goes to that location's staffing manager."} />
      {requests.length === 0 ? (
        <div className="card">
          <Empty>No request yet. Open a deal and use &quot;{viewer.role === 'account_lead' ? 'Request more staffing' : 'Request other location'}&quot;.</Empty>
        </div>
      ) : (
      <div className="card">
        <table>
          <thead><tr><th>Date</th><th>Deal</th><th>Request</th><th>From</th><th>To location</th><th>Period</th><th>Status</th><th /></tr></thead>
          <tbody>
            {requests.map((r) => {
              const deal = r.dealId ? ix.deal.get(r.dealId) : undefined;
              const canDecide = r.status === 'open' && (viewer.role === 'leadership' || viewer.locationId === r.locationId);
              return (
                <tr key={r.id}>
                  <td>{r.createdAt.slice(0, 10)}</td>
                  <td>{deal ? <NameLink href={links.deal(deal.id)}>{deal.name}</NameLink> : ''}</td>
                  <td>{r.description}<div className="small muted">{[r.seniority, r.skillId && ix.skill.get(r.skillId)?.name, `${r.allocationPct}%`].filter(Boolean).join(' · ')}</div>
                    {r.personId && <div className="small muted">asked: <NameLink href={links.person(r.personId)} bold={false}>{ix.person.get(r.personId)?.name}</NameLink></div>}
                    {r.replacesPersonId && <div className="small muted">replaces: <NameLink href={links.person(r.replacesPersonId)} bold={false}>{ix.person.get(r.replacesPersonId)?.name}</NameLink></div>}</td>
                  <td>{userName(r.requestedBy)}</td>
                  <td>{ix.location.get(r.locationId)?.name}</td>
                  <td>{r.start} → {r.end}</td>
                  <td><StateBadge state={r.status} />{r.decisionNote ? <div className="small muted">{r.decisionNote}</div> : null}</td>
                  <td>{canDecide && <RequestDecision id={r.id} />}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      )}
    </>
  );
}
