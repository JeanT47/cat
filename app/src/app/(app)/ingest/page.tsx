import { DecisionButtons, PasteForm } from '@/components/IngestForms';
import { Empty, NameLink, PageTitle } from '@/components/ui';
import { getIndex } from '@/db/repository';
import { getViewer } from '@/lib/session';
import { makeLinker } from '@/services/links';
import { changesFor, describeChange } from '@/services/ingest';
import { sampleTranscript } from '@/services/ingest-samples';

export default async function InboxPage() {
  const viewer = await getViewer();
  const pending = changesFor(viewer);
  const ix = getIndex();
  const links = makeLinker(ix, viewer);
  const dealOf = (id: unknown) => ix.deal.get(String(id));
  const SOURCE = { email: 'Email', transcript: 'Meeting', assistant: 'Assistant' } as Record<string, string>;

  return (
    <>
      <PageTitle title="Inbox" sub="Changes found in emails and meetings, or proposed by the assistant. Nothing is applied until you accept it." />
      {viewer.role !== 'account_lead' && <div className="card" style={{ marginBottom: 14 }}><h2>Read an email or a meeting</h2><PasteForm sample={sampleTranscript()} /></div>}
      <div className="card">
        <h2>Waiting for your decision</h2>
        <table>
          <thead><tr><th>Proposal</th><th>Deal</th><th>Source</th><th /></tr></thead>
          <tbody>
            {pending.map((c) => {
              const { title, detail } = describeChange(c);
              const evidence = (c.extracted as Record<string, unknown>).evidence;
              return (
                <tr key={c.id}>
                  <td>
                    <b>{title}</b>
                    {detail && <div className="small muted">{detail}</div>}
                    {evidence ? <div className="small muted">&quot;{String(evidence)}&quot;</div> : null}
                  </td>
                  <td>{dealOf((c.extracted as Record<string, unknown>).dealId) && <NameLink href={links.deal(String((c.extracted as Record<string, unknown>).dealId))} bold={false}>{dealOf((c.extracted as Record<string, unknown>).dealId)?.name}</NameLink>}</td>
                  <td className="small">{SOURCE[c.sourceKind] ?? c.sourceKind}</td>
                  <td><DecisionButtons id={c.id} /></td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {pending.length === 0 && <Empty>Nothing waiting. Paste an email or a meeting above to get proposals.</Empty>}
      </div>
    </>
  );
}
