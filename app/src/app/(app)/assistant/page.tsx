import { redirect } from 'next/navigation';
import { flatten, href } from '@/lib/format';

/** The assistant now lives on the home page; this keeps old links (and "Ask the assistant" links with a question) working. */
export default async function AssistantPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = flatten(await searchParams);
  redirect(href('/home', { q: params.q }));
}
