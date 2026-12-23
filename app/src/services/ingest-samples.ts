/**
 * A realistic weekly pipeline meeting, built from the data of the demo so that the names in it exist.
 * It lets the demo show "paste a meeting transcript, get the changes" without a real recording.
 * (Real meeting recordings are subject to ACV's recording policy: confidential, financial and executive meetings must not be imported.)
 */
import { getIndex } from '@/db/repository';
import { addDays } from '@/domain/dates';
import { isPipeline } from '@/domain/revenue';

/** Text of a sample weekly staffing and pipeline meeting, or an empty string when the data has nothing to talk about. */
export function sampleTranscript(): string {
  const ix = getIndex();
  const today = ix.snapshot.today;

  const toSign = ix.snapshot.deals.filter((d) => isPipeline(d) && d.status === 'negotiation').sort((a, b) => b.probability - a.probability)[0];
  const ending = ix.snapshot.deals.filter((d) => d.status === 'active' && d.end > today).sort((a, b) => a.end.localeCompare(b.end))[0];
  const slipping = ix.snapshot.deals.filter((d) => isPipeline(d) && d.id !== toSign?.id && d.start > today).sort((a, b) => a.start.localeCompare(b.start))[0];
  const onDeal = ix.snapshot.assignments.find((a) => a.end > addDays(today, 60) && a.start <= today);
  const person = onDeal && ix.person.get(onDeal.personId);

  const lines = ['Weekly staffing and pipeline meeting', ''];
  if (toSign) lines.push(`Account lead: Good news, the client confirmed this morning: ${toSign.name} is signed. We can start on ${toSign.start} as planned.`);
  if (slipping) lines.push(`Account lead: On the other hand, ${slipping.name} is slipping. The client now wants to start on ${addDays(slipping.start, 21)} and we should treat it as 40% likely.`);
  if (ending) lines.push(`Staffing manager: ${ending.name} was due to end on ${ending.end}.`, `Account lead: The client just agreed to extend it until ${addDays(ending.end, 90)}.`);
  if (person) lines.push(`Staffing manager: Heads up, ${person.name} will be on leave from ${addDays(today, 30)} to ${addDays(today, 40)}.`);
  return lines.length > 2 ? lines.join('\n') : '';
}
