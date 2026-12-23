import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Kpi, NameLink, PageTitle } from '@/components/ui';
import { getIndex } from '@/db/repository';
import { allocationOnDay } from '@/domain/capacity';
import { usd } from '@/lib/format';
import { getViewer } from '@/lib/session';
import { makeLinker } from '@/services/links';
import { canSeeCost, canSeePerson } from '@/services/rights';

export default async function PersonPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const viewer = await getViewer();
  const ix = getIndex();
  const person = ix.person.get(id);
  if (!person || !canSeePerson(ix, viewer, id)) notFound();

  const links = makeLinker(ix, viewer);
  const planningHref = links.planning({ q: person.name });
  const today = ix.snapshot.today;
  const assignments = [...(ix.assignmentsByPerson.get(id) ?? [])].sort((a, b) => b.start.localeCompare(a.start));
  const absences = (ix.absencesByPerson.get(id) ?? []).filter((a) => a.end >= today).sort((a, b) => a.start.localeCompare(b.start));
  const skills = Object.entries(person.skills).sort((a, b) => b[1] - a[1]);
  const sectors = Object.entries(person.sectors).sort((a, b) => b[1] - a[1]).slice(0, 5);

  return (
    <>
      <div className="crumbs"><Link href="/people">People</Link></div>
      <PageTitle title={person.name} sub={`${person.fn} · ${person.seniority} · ${ix.location.get(person.locationId)?.name} · ${person.yearsExperience} years of experience`} />
      {planningHref && <div className="row" style={{ marginBottom: 12 }}><Link className="btn small" href={planningHref}>See in planning</Link></div>}
      <div className="grid cols-4" style={{ marginBottom: 14 }}>
        <Kpi label="Allocated today" value={`${allocationOnDay(ix, id, today)}%`} sub={`Contract ${person.contractPct}%`} />
        <Kpi label="Languages" value={person.languages.join(', ')} />
        <Kpi label="Background" value={<span style={{ fontSize: 15 }}>{person.background}</span>} />
        {canSeeCost(viewer) && <Kpi label="Daily cost (dummy)" value={usd(person.dailyCost)} sub="Leadership only" />}
      </div>
      <div className="grid cols-2">
        <div className="card">
          <h2>Skills</h2>
          <table><tbody>{skills.map(([skillId, level]) => <tr key={skillId}><td>{ix.skill.get(skillId)?.name}</td><td className="num">{'●'.repeat(level)}{'○'.repeat(5 - level)}</td></tr>)}</tbody></table>
          <h3 style={{ marginTop: 12 }}>Sector experience</h3>
          <div className="small">{sectors.map(([sectorId, years]) => `${ix.snapshot.sectors.find((s) => s.id === sectorId)?.name} (${years} y)`).join(' · ') || 'None'}</div>
        </div>
        <div className="card">
          <h2>Assignments</h2>
          <table>
            <thead><tr><th>Deal</th><th>Client</th><th>Role</th><th>Period</th><th className="num">%</th></tr></thead>
            <tbody>
              {assignments.slice(0, 15).map((a) => {
                const role = ix.role.get(a.dealRoleId);
                const deal = role && ix.deal.get(role.dealId);
                const client = deal && ix.client.get(deal.clientId);
                return (
                  <tr key={a.id}>
                    <td>{deal ? <NameLink href={links.deal(deal.id)} bold={false}>{deal.name}</NameLink> : ''}</td>
                    <td className="small">{client && <NameLink href={links.client(client.id)} bold={false}>{client.name}</NameLink>}</td>
                    <td className="small">{role && `${role.seniority} ${ix.skill.get(role.skillId)?.name}`}</td>
                    <td className="small">{a.start} → {a.end}</td>
                    <td className="num">{a.allocationPct}</td>
                  </tr>
                );
              })}
              {assignments.length === 0 && <tr><td colSpan={5} className="muted">Nothing assigned: this person is free.</td></tr>}
            </tbody>
          </table>
          {absences.length > 0 && (
            <>
              <h3 style={{ marginTop: 12 }}>Upcoming absences</h3>
              <div className="small">{absences.map((a) => `${a.type} ${a.start} → ${a.end}`).join(' · ')}</div>
            </>
          )}
        </div>
      </div>
    </>
  );
}
