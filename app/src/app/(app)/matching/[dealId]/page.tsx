import { notFound } from 'next/navigation';
import { SwipeDeck } from '@/components/SwipeDeck';
import { PageTitle } from '@/components/ui';
import { NO_GO_REASONS } from '@/domain/matching';
import { requireRole } from '@/lib/session';
import { deckFor, type MatchDeck } from '@/services/matching';

export default async function MatchingDealPage({ params }: { params: Promise<{ dealId: string }> }) {
  const viewer = await requireRole('staffing_manager', 'leadership');
  const { dealId } = await params;
  let deck: MatchDeck;
  try { deck = deckFor(viewer, dealId); } catch { notFound(); }
  return (
    <>
      <PageTitle title={deck.dealName} sub={deck.mission} />
      <SwipeDeck deck={deck} reasons={[...NO_GO_REASONS]} />
    </>
  );
}
