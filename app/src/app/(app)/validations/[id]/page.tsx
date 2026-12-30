import { notFound } from 'next/navigation';
import { ProposalCardView } from '@/components/ProposalCard';
import { PageTitle } from '@/components/ui';
import { getViewer } from '@/lib/session';
import { cardOf } from '@/services/proposals';

export default async function ProposalPage({ params }: { params: Promise<{ id: string }> }) {
  const viewer = await getViewer();
  const { id } = await params;
  let card;
  try { card = cardOf(viewer, id); } catch { notFound(); }
  return (
    <>
      <PageTitle title="Staffing proposal" sub="Review the plan, answer or comment. Nothing is applied before its creator confirms." />
      <ProposalCardView initial={card} />
    </>
  );
}
