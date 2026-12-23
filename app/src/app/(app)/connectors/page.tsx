import Link from 'next/link';
import { SyncEmbeddingsButton } from '@/components/SyncEmbeddingsButton';
import { PageTitle } from '@/components/ui';
import { allConnectors } from '@/integrations/registry';
import { requireRole } from '@/lib/session';
import { listConnectors, type ConnectorStatus } from '@/services/connectors';
import { embeddingStatus } from '@/services/embeddings';

const STATUS: Record<ConnectorStatus, { text: string; cls: string; icon: string }> = {
  connected: { text: 'Connected', cls: 'ok', icon: '●' },
  'needs-setup': { text: 'Needs setup', cls: 'warn', icon: '▲' },
  demo: { text: 'Demo mode', cls: 'info', icon: '◐' },
  planned: { text: 'Planned', cls: 'brand', icon: '○' },
};
const DIRECTION = { in: 'Input', out: 'Output', both: 'Input and output' };

/** Catalogue of tools Cat's-Eye plugs into: what works today, what needs settings, what is planned. */
export default async function ConnectorsPage() {
  await requireRole('leadership');
  const connectors = listConnectors();
  const categories = [...new Set(connectors.map((c) => c.category))];
  const index = embeddingStatus();
  const toolConnectors = allConnectors();

  return (
    <>
      <PageTitle title="Connectors" sub="The tools Cat's-Eye plugs into, so nobody types things twice. Settings are read from app/.env.local; values are never shown." />
      <div className="chips">
        {(Object.keys(STATUS) as ConnectorStatus[]).map((s) => (
          <span key={s} className="small"><span className={`badge ${STATUS[s].cls}`}>{STATUS[s].icon} {STATUS[s].text}</span> {connectors.filter((c) => c.status === s).length}</span>
        ))}
      </div>
      <section className="card" style={{ marginBottom: 18 }}>
        <h2>Search by meaning (Mistral Embed)</h2>
        <p className="small muted">
          Profiles and missions are turned into vectors, so the assistant, the candidate ranking and the &quot;similar missions&quot; block understand what a person or a mission is about.
          Only new or changed items are sent to the model. Names, emails, costs and deal values are never part of the texts. Model: <code>{index.model}</code>.
        </p>
        <ul className="small" style={{ paddingLeft: 18 }}>
          {index.kinds.map((k) => <li key={k.kind}>{{ person: 'Profiles', role: 'Roles of open deals', deal: 'Missions' }[k.kind]}: {k.indexed} of {k.total} indexed</li>)}
        </ul>
        <SyncEmbeddingsButton pending={index.pending} configured={index.configured} />
      </section>
      <section className="card" style={{ marginBottom: 18 }}>
        <h2>Tools the alerts can use</h2>
        <p className="small muted">
          An alert proposes actions that run through these tools, and only after a person approves each one. A <b>read</b> tool looks something up;
          a <b>write</b> tool changes something outside Cat&apos;s-Eye. In the demo every built-in connector is simulated: nothing leaves the app.
          To plug a real tool through MCP, list its server and the tools to offer in <code>MCP_SERVERS</code> (see <code>.env.example</code>).
        </p>
        <table className="small">
          <thead><tr><th>Connector</th><th>Mode</th><th>Tool</th><th>Type</th><th>Who can approve</th></tr></thead>
          <tbody>
            {toolConnectors.flatMap((c) => c.tools.map((t, i) => (
              <tr key={`${c.id}.${t.name}`}>
                <td>{i === 0 ? <><b>{c.name}</b><div className="muted">{c.note}</div></> : ''}</td>
                <td>{i === 0 ? <span className={`badge ${c.mode === 'live' ? 'ok' : 'info'}`}>{c.mode}</span> : ''}</td>
                <td>{t.title}</td>
                <td>{t.risk}</td>
                <td>{t.roles.join(', ').replaceAll('_', ' ')}</td>
              </tr>
            )))}
          </tbody>
        </table>
      </section>
      {categories.map((category) => (
        <section key={category} style={{ marginBottom: 18 }}>
          <h2>{category}</h2>
          <div className="grid cols-3">
            {connectors.filter((c) => c.category === category).map((c) => (
              <div key={c.id} className="card">
                <div className="row" style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
                  <h3 style={{ margin: 0 }}>{c.name}</h3>
                  <span className={`badge ${STATUS[c.status].cls}`}>{STATUS[c.status].icon} {STATUS[c.status].text}</span>
                </div>
                <div className="small muted" style={{ margin: '2px 0 6px' }}>{DIRECTION[c.direction]}</div>
                <p className="small">{c.purpose}</p>
                {c.settings.length > 0 && (
                  <ul className="small" style={{ margin: '6px 0', paddingLeft: 18 }}>
                    {c.settings.map((s) => <li key={s.name}><code>{s.name}</code> {s.present ? '✓ set' : '✗ missing'}</li>)}
                  </ul>
                )}
                <details>
                  <summary className="small">{c.status === 'planned' ? 'How it would work' : 'How to connect'}</summary>
                  <ol className="small" style={{ paddingLeft: 18 }}>{c.steps.map((step) => <li key={step}>{step}</li>)}</ol>
                </details>
                {c.usedAt && <p className="small" style={{ marginTop: 8 }}><Link href={c.usedAt.href} style={{ textDecoration: 'underline' }}>{c.usedAt.label}</Link></p>}
              </div>
            ))}
          </div>
        </section>
      ))}
      <p className="small muted">Before connecting a real tool to real data, get the approval of your security team. Connectors read and write only through the same rights checks as the rest of the app.</p>
    </>
  );
}
