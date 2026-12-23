import Link from 'next/link';
import { notFound } from 'next/navigation';
import { PrepareStaffingButton } from '@/components/PrepareStaffingButton';
import { RequestForm } from '@/components/RequestForm';
import { Kpi, NameLink, PageTitle } from '@/components/ui';
import { getIndex } from '@/db/repository';
import { listRequests } from '@/db/store';
import { extensionProbability } from '@/domain/forecast';
import { rankCandidates, scoreMatch } from '@/domain/match';
import { dealCost, dealRevenue, isPipeline, isSigned } from '@/domain/revenue';
import { flatten, pct, usd } from '@/lib/format';
import { getViewer } from '@/lib/session';
import { makeLinker } from '@/services/links';
import { closenessFor, similarDeals } from '@/services/embeddings';
import { candidatePool } from '@/services/plans';
import { canSeeCost, canSeeDealValue, visibleDeals, visiblePeople } from '@/services/rights';

const TOP_CANDIDATES = 3;

export default async function DealPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { id } = await params;
  // ?meaning=off ranks the candidates with the rules only, to compare with the ranking that also uses the meaning of profiles.
  const useMeaning = flatten(await searchParams).meaning !== 'off';
  const viewer = await getViewer();
  const ix = getIndex();
  const deal = visibleDeals(ix, viewer).find((d) => d.id === id);
  if (!deal) notFound();

  const client = ix.client.get(deal.clientId);
  const links = makeLinker(ix, viewer);
  const planningHref = links.planning({ client: deal.clientId });
  const today = ix.snapshot.today;
  const roles = ix.rolesByDeal.get(deal.id) ?? [];
  const period = { start: deal.start > today ? deal.start : today, end: deal.end };
  const canStaff = viewer.role !== 'account_lead' && isSigned(deal);
  const pool = candidatePool(viewer);
  const accountLead = ix.snapshot.users.find((u) => u.id === deal.accountLeadId);
  const extension = deal.status === 'active' ? extensionProbability(ix, deal) : undefined;
  const requests = listRequests().filter((r) => r.dealId === deal.id);
  const full = { start: deal.start, end: deal.end };
  const onDealIds = new Set(roles.flatMap((r) => (ix.assignmentsByRole.get(r.id) ?? []).map((a) => a.personId)));
  const similar = similarDeals(viewer, deal.id);
  const hasMeaning = roles.some((r) => closenessFor(r) !== undefined);
  const peopleOnThisDeal = [...onDealIds].map((id) => ix.person.get(id)).filter((p) => p !== undefined).map((p) => ({ id: p.id, name: p.name }));

  return (
    <>
      <div className="crumbs"><Link href="/deals">Deals</Link> / <NameLink href={links.client(deal.clientId)} bold={false}>{client?.name}</NameLink></div>
      <PageTitle title={deal.name} sub={`${client?.name} · ${client?.siteCity}, ${client?.country} · ${deal.mode} · ${deal.start} → ${deal.end} · account lead ${accountLead?.name ?? deal.accountLeadId}`} />
      <div className="grid cols-4" style={{ marginBottom: 14 }}>
        <Kpi label="Status" value={deal.status} sub={isPipeline(deal) ? `${pct(deal.probability)} chance to sign` : undefined} />
        <Kpi label="Roles" value={roles.length} sub={`${roles.filter((r) => (ix.assignmentsByRole.get(r.id) ?? []).length === 0).length} without anybody`} />
        {canSeeDealValue(viewer, deal) && <Kpi label="Deal value" value={usd(deal.valueUsd)} sub={`${deal.daysSold} days sold`} />}
        {canSeeCost(viewer) && <Kpi label="Margin" value={pct(Math.max(0, 1 - dealCost(ix, deal, full) / Math.max(1, dealRevenue(ix, deal, full))))} sub="Revenue minus dummy cost" />}
        {extension && <Kpi label="Extension chance" value={pct(extension.value)} sub={extension.reasons.join(' · ')} />}
      </div>

      <div className="card" style={{ marginBottom: 14 }}>
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <h2>Roles and people</h2>
          <div className="row" style={{ gap: 6 }}>
            {hasMeaning && <Link className="btn small" href={useMeaning ? `/deals/${deal.id}?meaning=off` : `/deals/${deal.id}`}>{useMeaning ? 'Compare: rules only' : 'Back to rules + meaning'}</Link>}
            {canStaff && <PrepareStaffingButton dealId={deal.id} />}
            {planningHref && <Link className="btn small" href={planningHref}>See the team in planning</Link>}
            {viewer.role !== 'account_lead' && <Link className="btn small" href={`/outbox/new?deal=${deal.id}`}>Draft email</Link>}
            <a className="btn small" href="#request">{viewer.role === 'account_lead' ? 'Request more staffing' : 'Request other location'}</a>
          </div>
        </div>
        <table>
          <thead><tr><th>Role</th><th>Needs</th><th className="num">FTE</th><th>People</th><th>Best candidates (not yet assigned)</th></tr></thead>
          <tbody>
            {roles.map((role) => {
              const assigned = ix.assignmentsByRole.get(role.id) ?? [];
              const candidates = assigned.length === 0 ? rankCandidates(ix, role, deal, pool, period, Math.round(role.fte * 100), TOP_CANDIDATES, useMeaning ? closenessFor(role) : undefined) : [];
              return (
                <tr key={role.id}>
                  <td><b>{role.seniority}</b> {ix.skill.get(role.skillId)?.name}</td>
                  <td className="small muted">level {role.minLevel}+{role.onSiteDaysPerWeek ? `, ${role.onSiteDaysPerWeek} days on site` : ''}</td>
                  <td className="num">{role.fte}</td>
                  <td>
                    {assigned.length === 0 && <span className="badge bad">Open</span>}
                    {assigned.map((a) => {
                      const person = ix.person.get(a.personId);
                      if (!person) return null;
                      const match = scoreMatch(ix, person, role, deal);
                      return (
                        <div key={a.id}>
                          <NameLink href={links.person(person.id)}>{person.name}</NameLink> <span className="small muted">{ix.location.get(person.locationId)?.name} · match {match.total}</span>
                          <div className="small muted">{a.start} → {a.end}, {a.allocationPct}%</div>
                        </div>
                      );
                    })}
                  </td>
                  <td className="small">
                    {candidates.map((c) => (
                      <div key={c.person.id}><NameLink href={links.person(c.person.id)} bold={false}>{c.person.name}</NameLink> ({ix.location.get(c.person.locationId)?.name}) <b>{c.match.total}</b>{c.match.meaning !== undefined && <span className="muted"> (meaning {c.match.meaning})</span>} <span className="muted">{c.match.notes[0]}</span></div>
                    ))}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {similar.length > 0 && (
        <div className="card" style={{ marginBottom: 14 }}>
          <h2>Similar missions</h2>
          <div className="crumbs">Found by meaning (name, sector, roles needed, notes), closest first. Not a percentage.</div>
          {similar.map((s) => {
            const other = ix.deal.get(s.dealId);
            return other && <div key={s.dealId} className="small"><NameLink href={`/deals/${other.id}`}>{other.name}</NameLink> <span className="muted">· {ix.client.get(other.clientId)?.name} · {other.status}</span></div>;
          })}
        </div>
      )}

      {requests.length > 0 && (
        <div className="card" style={{ marginBottom: 14 }}>
          <h2>Requests for this deal</h2>
          {requests.map((r) => <div key={r.id} className="small">{r.createdAt.slice(0, 10)} · {r.description} → {ix.location.get(r.locationId)?.name}: <b>{r.status}</b></div>)}
        </div>
      )}

      <div className="card" id="request">
        {viewer.role === 'account_lead' ? (
          <>
            <h2>Request more staffing</h2>
            <p className="muted small">Ask for more people on this deal: by profile, a named person, or a replacement. The staffing manager of the location you pick will accept or refuse.</p>
          </>
        ) : (
          <>
            <h2>Request people from another location</h2>
            <p className="muted small">The staffing manager of that location will see the request and accept or refuse it.</p>
          </>
        )}
        <RequestForm dealId={deal.id} defaultStart={period.start} defaultEnd={deal.end}
          locations={ix.snapshot.locations.map((l) => ({ id: l.id, name: l.name }))}
          skills={ix.snapshot.skills.map((s) => ({ id: s.id, name: s.name }))}
          people={visiblePeople(ix, viewer).map((p) => ({ id: p.id, name: p.name, location: ix.location.get(p.locationId)?.name ?? '' }))}
          onDeal={peopleOnThisDeal} />
      </div>
    </>
  );
}
