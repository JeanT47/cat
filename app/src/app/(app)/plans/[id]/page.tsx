import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ApplyLineButton } from '@/components/ApplyLineButton';
import { PageTitle } from '@/components/ui';
import { getIndex } from '@/db/repository';
import { getPlan } from '@/db/store';
import { href } from '@/lib/format';
import { requireRole } from '@/lib/session';

export default async function PlanPage({ params }: { params: Promise<{ id: string }> }) {
  await requireRole('staffing_manager', 'leadership');
  const { id } = await params;
  const plan = getPlan(id);
  if (!plan) notFound();
  const ix = getIndex();
  const deal = ix.deal.get(plan.dealId);

  return (
    <>
      <PageTitle title="Staffing plan (draft)" sub={<>For <Link href={`/deals/${plan.dealId}`}><b>{deal?.name}</b></Link>. Nothing is assigned until you apply a line.</>} />
      <div className="card">
        <table>
          <thead><tr><th>Role</th><th>Proposed person</th><th className="num">Match</th><th>Notes</th><th>Status</th><th /></tr></thead>
          <tbody>
            {plan.plan.map((line) => {
              const role = ix.role.get(line.roleId);
              const person = line.personId ? ix.person.get(line.personId) : undefined;
              const filled = (ix.assignmentsByRole.get(line.roleId) ?? []).length > 0;
              return (
                <tr key={line.roleId}>
                  <td><b>{role?.seniority} {ix.skill.get(role?.skillId ?? '')?.name}</b><div className="small muted">{role && Math.round(role.fte * 100)}% from {deal?.start}</div></td>
                  <td>{person ? <Link href={`/people/${person.id}`}>{person.name}</Link> : <span className="muted">nobody</span>}{person && <div className="small muted">{ix.location.get(person.locationId)?.name}, {person.seniority}</div>}</td>
                  <td className="num">{line.matchScore ?? '-'}</td>
                  <td className="small">{line.note}</td>
                  <td>{filled ? <span className="badge ok">Assigned</span> : <span className="badge brand">Proposed</span>}</td>
                  <td>{!filled && person && <ApplyLineButton planId={plan.id} roleId={line.roleId} personId={person.id} personName={person.name} />}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <div className="row" style={{ marginTop: 14 }}>
          <Link className="btn" href={href('/outbox/new', { deal: plan.dealId, plan: plan.id })}>Draft email about this plan</Link>
          <Link className="btn" href={`/deals/${plan.dealId}`}>Back to the deal</Link>
        </div>
      </div>
    </>
  );
}
