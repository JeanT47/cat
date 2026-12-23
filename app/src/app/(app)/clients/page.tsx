import Link from 'next/link';
import { ChatPanel } from '@/components/ChatPanel';
import { Empty, Kpi, NameLink, PageTitle } from '@/components/ui';
import { getIndex } from '@/db/repository';
import { llmConfigured } from '@/llm/mistral';
import { pct, usd } from '@/lib/format';
import { requireRole } from '@/lib/session';
import { assistantPageData } from '@/services/assistant-page';
import { buildClientsView } from '@/services/clients-view';
import { makeLinker } from '@/services/links';

export default async function ClientsPage() {
  const viewer = await requireRole('account_lead');
  const ix = getIndex();
  const links = makeLinker(ix, viewer);
  const view = buildClientsView(viewer);
  const { skills, suggestions } = assistantPageData(viewer.role);
  const signedCount = view.clients.reduce((n, c) => n + c.signed.length, 0);
  const pipelineCount = view.clients.reduce((n, c) => n + c.pipeline.length, 0);
  const openRoles = view.clients.reduce((n, c) => n + c.openRoles, 0);

  return (
    <>
      <PageTitle title="My clients" sub="Your clients, their deals and the people who could be proposed." />
      <div className="grid cols-4" style={{ marginBottom: 14 }}>
        <Kpi label="Clients" value={view.clients.length} />
        <Kpi label="Signed deals" value={signedCount} sub={`${openRoles} roles without anybody`} />
        <Kpi label="In the pipeline" value={pipelineCount} />
        <Kpi label="People available" value={view.availableTotal} sub="Across all locations" />
      </div>

      <div className="grid cols-main">
        <div className="card">
          <h2>Clients and deals</h2>
          <table>
            <thead><tr><th>Client</th><th>Signed deals</th><th>Pipeline</th><th className="num">Open roles</th><th className="num">Value</th></tr></thead>
            <tbody>
              {view.clients.map((c) => (
                <tr key={c.clientId}>
                  <td><b>{c.name}</b><div className="small muted">{c.sector}</div></td>
                  <td>{c.signed.map((d) => <div key={d.id}><Link href={`/deals/${d.id}`}>{d.name.replace(`${c.name}: `, '')}</Link> <span className="small muted">ends {d.end}</span></div>)}</td>
                  <td>{c.pipeline.map((d) => <div key={d.id}><Link href={`/deals/${d.id}`}>{d.name.replace(`${c.name}: `, '')}</Link> <span className="small muted">{pct(d.probability)}</span></div>)}</td>
                  <td className="num">{c.openRoles || ''}</td>
                  <td className="num">{usd([...c.signed, ...c.pipeline].reduce((s, d) => s + d.valueUsd, 0))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div>
          <div className="card" style={{ marginBottom: 14 }}>
            <h2>Your contracts ending in 90 days</h2>
            {view.rollOffs.length === 0 && <Empty>No contract of yours ends in the next 90 days.</Empty>}
            {view.rollOffs.map((r) => (
              <div key={r.deal.id} className="small" style={{ margin: '6px 0' }}>
                <Link href={`/deals/${r.deal.id}`}><b>{r.deal.name}</b></Link> ends {r.end}. Extension chance {pct(r.extensionProbability)}.
              </div>
            ))}
          </div>
          <div className="card">
            <h2>Available people</h2>
            {view.available.map((p) => (
              <div key={p.id} className="small" style={{ margin: '4px 0' }}><NameLink href={links.person(p.id)}>{p.name}</NameLink> · {ix.location.get(p.locationId)?.name} · {p.fn}, {p.seniority}</div>
            ))}
            {view.available.length === 0 && <Empty>Nobody is available right now.</Empty>}
            <Link className="small" href="/people?available=1" style={{ textDecoration: 'underline' }}>See everybody available</Link>
          </div>
        </div>
      </div>

      <h2 style={{ marginTop: 18 }}>Ask the assistant</h2>
      <ChatPanel skills={skills} suggestions={suggestions} configured={llmConfigured()} />
    </>
  );
}
