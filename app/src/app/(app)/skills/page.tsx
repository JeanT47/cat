import { PageTitle } from '@/components/ui';
import { SkillForm } from '@/components/SkillForm';
import { getIndex } from '@/db/repository';
import { listSkills } from '@/db/store';
import { toolsFor } from '@/llm/tools';
import { getViewer } from '@/lib/session';

const ROLE_NAMES = { account_lead: 'Account lead', staffing_manager: 'Staffing manager', leadership: 'Leadership' };

export default async function SkillsPage() {
  const viewer = await getViewer();
  const ix = getIndex();
  const ownerName = (id: string) => ix.snapshot.users.find((u) => u.id === id)?.name ?? id;
  const skills = listSkills().filter((s) => s.status === 'published' || s.owner === viewer.userId || viewer.role === 'leadership');
  return (
    <>
      <PageTitle title="Skills" sub="A skill is a ready-made job for the assistant. It always runs with the rights of the person who runs it." />
      <div className="grid cols-2" style={{ marginBottom: 18 }}>
        {skills.map((s) => (
          <div className="card" key={s.id}>
            <div className="row" style={{ justifyContent: 'space-between' }}>
              <b>{s.name}</b>
              <span className="small muted">{s.owner === 'system' ? 'built-in' : `by ${ownerName(s.owner)}`} · v{s.version} · {s.status}</span>
            </div>
            <p className="small">{s.description}</p>
            <div className="small muted">Roles: {s.allowedRoles.map((r) => ROLE_NAMES[r]).join(', ')}</div>
            <div className="small muted">Tools: {s.allowedTools.join(', ')}</div>
          </div>
        ))}
      </div>
      <h2>Create a skill</h2>
      <SkillForm tools={toolsFor(viewer.role).map((t) => ({ name: t.name, description: t.description }))} />
    </>
  );
}
