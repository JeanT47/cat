import { EmailEditor } from '@/components/EmailEditor';
import { PageTitle } from '@/components/ui';
import { flatten } from '@/lib/format';
import { getViewer } from '@/lib/session';
import { draftForDeal } from '@/services/email';

export default async function NewEmailPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const viewer = await getViewer();
  const params = flatten(await searchParams);
  const draft = (params.deal && draftForDeal(viewer, params.deal)) || { to: '', subject: '', body: '' };
  return (
    <>
      <PageTitle title="New email" sub="Pre-written from the deal data. Edit it, then save the draft." />
      <EmailEditor {...draft} />
    </>
  );
}
