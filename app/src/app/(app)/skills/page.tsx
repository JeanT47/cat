import { PageTitle } from '@/components/ui';
import { SkillActions } from '@/components/SkillActions';
import { SkillForm } from '@/components/SkillForm';
import { getIndex } from '@/db/repository';
import { isBuiltIn, STATUS_LABEL } from '@/domain/skills';
import { toolsFor } from '@/llm/tools';
import { getViewer } from '@/lib/session';
import { skillCardsFor, type SkillCard } from '@/services/skills';

const ROLE_NAMES = { account_lead: 'Account lead', staffing_manager: 'Staffing manager', leadership: 'Leadership' };
const ACTION_LABEL = { submitted: 'sent for review', activated: 'activated', approved: 'approved', rejected: 'rejected', retired: 'switched off' };

export default async function SkillsPage() {
  const viewer = await getViewer();
  const ix = getIndex();
  const name = (id: string) => (id === 'system' ? 'built-in' : ix.snapshot.users.find((u) => u.id === id)?.name ?? id);
  const tools = toolsFor(viewer.role).map((t) => ({ name: t.name, description: t.description }));
  const cards = skillCardsFor(viewer);

  const toReview = cards.filter((c) => c.can.review);
  const mine = cards.filter((c) => c.owner === viewer.userId);
  const available = cards.filter((c) => c.can.run && c.owner !== viewer.userId);
  const others = viewer.role === 'leadership' ? cards.filter((c) => c.owner !== viewer.userId && !c.can.run && !c.can.review) : [];

  const Card = ({ s, edit }: { s: SkillCard; edit?: boolean }) => (
    <div className="card" key={s.id}>
      <div className="row" style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <b>{s.name}</b>
        <span className="small muted">{isBuiltIn(s) ? 'built-in' : `by ${name(s.owner)}`} · v{s.version} · <b>{STATUS_LABEL[s.status]}</b></span>
      </div>
      <p className="small">{s.description}</p>
      <div className="small muted">{s.scope === 'personal' ? 'Runs for its owner only' : `Roles: ${s.allowedRoles.map((r) => ROLE_NAMES[r]).join(', ')}`}</div>
      <div className="small muted">Tools: {s.allowedTools.join(', ') || 'none'}</div>
      {s.can.review && (
        <div className="small" style={{ background: 'var(--brand-soft)', borderRadius: 8, padding: '8px 10px', margin: '8px 0' }}>
          <b>What it tells the assistant:</b>
          <div style={{ whiteSpace: 'pre-wrap' }}>{s.instructions}</div>
          {s.warnings.length > 0 && <div style={{ color: 'var(--bad)', marginTop: 4 }}>Look twice: {s.warnings.join('; ')}.</div>}
        </div>
      )}
      {s.status === 'draft' && s.scope === 'shared' && s.approver && <div className="small muted">When submitted, {s.approver} reviews it.</div>}
      {s.history.length > 0 && (
        <div className="small muted" style={{ marginTop: 4 }}>
          {s.history.slice(-3).map((h) => <div key={h.id}>v{h.version} {ACTION_LABEL[h.action]} by {name(h.actor)}, {h.onDay}{h.note ? `: ${h.note}` : ''}</div>)}
        </div>
      )}
      <SkillActions id={s.id} can={s.can} submitLabel={s.scope === 'personal' ? 'Activate' : 'Submit for review'} />
      {edit && s.can.edit && (
        <details style={{ marginTop: 8 }}>
          <summary className="small">Edit</summary>
          <SkillForm tools={tools} initial={{ id: s.id, name: s.name, description: s.description, instructions: s.instructions, allowedTools: s.allowedTools, allowedRoles: s.allowedRoles, scope: s.scope }} />
          {s.scope === 'shared' && s.status !== 'draft' && <p className="small muted">Saving sends it back to draft: what was reviewed is what runs.</p>}
        </details>
      )}
    </div>
  );

  return (
    <>
      <PageTitle title="Skills" sub="A skill is a ready-made job for the assistant. It always runs with the rights of the person who runs it. A skill for other people is reviewed before it can run." />
      {toReview.length > 0 && (
        <section style={{ marginBottom: 18 }}>
          <h2>Waiting for your review ({toReview.length})</h2>
          <div className="grid cols-2">{toReview.map((s) => <Card key={s.id} s={s} />)}</div>
        </section>
      )}
      <section style={{ marginBottom: 18 }}>
        <h2>You can run</h2>
        <div className="grid cols-2">
          {available.map((s) => <Card key={s.id} s={s} />)}
          {available.length === 0 && <div className="card muted">No active skill yet.</div>}
        </div>
      </section>
      {mine.length > 0 && (
        <section style={{ marginBottom: 18 }}>
          <h2>Your skills</h2>
          <div className="grid cols-2">{mine.map((s) => <Card key={s.id} s={s} edit />)}</div>
        </section>
      )}
      {others.length > 0 && (
        <section style={{ marginBottom: 18 }}>
          <h2>Other skills (Leadership can switch any of them off)</h2>
          <div className="grid cols-2">{others.map((s) => <Card key={s.id} s={s} />)}</div>
        </section>
      )}
      <h2>Create a skill</h2>
      <SkillForm tools={tools} />
    </>
  );
}
