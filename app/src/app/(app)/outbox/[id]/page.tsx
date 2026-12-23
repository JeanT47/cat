import Link from 'next/link';
import { notFound } from 'next/navigation';
import { PageTitle } from '@/components/ui';
import { SendButtons } from '@/components/SendButtons';
import { getMessage } from '@/db/store';
import { getViewer } from '@/lib/session';
import { realSendConfigured } from '@/services/email';

export default async function MessagePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const viewer = await getViewer();
  const message = getMessage(id);
  if (!message || (viewer.role !== 'leadership' && message.createdBy !== viewer.userId)) notFound();

  return (
    <>
      <div className="crumbs"><Link href="/outbox">Outbox</Link></div>
      <PageTitle title={message.subject} sub={`To ${message.to} · status: ${message.status}${message.error ? ` (${message.error})` : ''}`} />
      <div className="card" style={{ maxWidth: 720, whiteSpace: 'pre-wrap', marginBottom: 14 }}>{message.body}</div>
      {message.status === 'draft' && <SendButtons id={message.id} realSendConfigured={realSendConfigured()} />}
    </>
  );
}
