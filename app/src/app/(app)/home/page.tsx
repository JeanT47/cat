import { HomeAssistant } from '@/components/HomeAssistant';
import { PageTitle } from '@/components/ui';
import { llmConfigured } from '@/llm/mistral';
import { flatten } from '@/lib/format';
import { getViewer } from '@/lib/session';
import { assistantPageData } from '@/services/assistant-page';
import { buildBriefing } from '@/services/briefing';

/** Landing page of every role: the briefing of the day, then the chat. */
export default async function HomePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const viewer = await getViewer();
  const params = flatten(await searchParams);
  const briefing = buildBriefing(viewer);
  const { skills, suggestions } = assistantPageData(viewer.role);
  return (
    <>
      <PageTitle title="Cat's-Eye" sub="Your staffing assistant: it shows what matters, answers questions and prepares actions for you to confirm." />
      <HomeAssistant {...briefing} skills={skills} suggestions={suggestions} initialQuestion={params.q} configured={llmConfigured()} />
    </>
  );
}
