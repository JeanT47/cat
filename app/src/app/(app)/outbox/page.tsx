import Link from 'next/link';
import { Empty, PageTitle, StateBadge } from '@/components/ui';
import { listOutbox } from '@/db/store';
import { getViewer } from '@/lib/session';

export default async function OutboxPage() {
  const viewer = await getViewer();
  const messages = listOutbox().filter((m) => viewer.role === 'leadership' || m.createdBy === viewer.userId);
  return (
    <>
      <PageTitle title="Outbox" sub="Drafts and simulated emails stay inside the app. A real send only goes to the test inbox, after you confirm." />
      <div className="card">
        <table>
          <thead><tr><th>Date</th><th>To</th><th>Subject</th><th>Status</th></tr></thead>
          <tbody>
            {messages.map((m) => (
              <tr key={m.id} className="click">
                <td>{m.createdAt.slice(0, 16).replace('T', ' ')}</td><td>{m.to}</td>
                <td><Link href={`/outbox/${m.id}`}><b>{m.subject}</b></Link></td><td><StateBadge state={m.status} /></td>
              </tr>
            ))}
          </tbody>
        </table>
        {messages.length === 0 && <Empty>Nothing yet. Use "Draft email" on a deal.</Empty>}
      </div>
    </>
  );
}
