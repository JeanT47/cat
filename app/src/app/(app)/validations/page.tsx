import { ProposalCardView } from '@/components/ProposalCard';
import { Empty, PageTitle } from '@/components/ui';
import { getViewer } from '@/lib/session';
import { listFor } from '@/services/proposals';

/** Staffing proposals the viewer made or was asked to validate. */
export default async function ValidationsPage() {
  const viewer = await getViewer();
  const all = listFor(viewer);
  const waiting = all.filter((x) => x.toDecide);
  const rest = all.filter((x) => !x.toDecide);
  return (
    <>
      <PageTitle title="Validations" sub="Staffing proposals prepared by the assistant. Share one with colleagues and validate it together; the creator applies it once everybody approved." />
      {all.length === 0 && <div className="card"><Empty>No proposal yet. Ask Cat&apos;s-Eye to staff a deal: the plan appears as a card with Apply and Share buttons.</Empty></div>}
      {waiting.length > 0 && (
        <section style={{ marginBottom: 18 }}>
          <h2>Waiting for your answer ({waiting.length})</h2>
          {waiting.map((x) => <ProposalCardView key={x.card.id} initial={x.card} />)}
        </section>
      )}
      {rest.length > 0 && (
        <section>
          <h2>{waiting.length ? 'Others' : 'Proposals'}</h2>
          {rest.map((x) => <ProposalCardView key={x.card.id} initial={x.card} />)}
        </section>
      )}
    </>
  );
}
