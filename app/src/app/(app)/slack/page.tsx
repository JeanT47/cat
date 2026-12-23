import Link from 'next/link';
import { SlackButtons } from '@/components/SlackButtons';
import { PageTitle } from '@/components/ui';
import { listSlack, type SlackMessage } from '@/db/store';
import { flatten, href } from '@/lib/format';
import { getViewer } from '@/lib/session';
import { slackRealConfigured } from '@/services/slack';

const when = (iso: string) => iso.slice(0, 16).replace('T', ' ');

/** Slack announcements: drafts waiting to be posted, and the feed of what was posted (simulated or real). */
export default async function SlackPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const viewer = await getViewer();
  const params = flatten(await searchParams);
  const all = listSlack();
  const channels = [...new Set(all.map((m) => m.channel))].sort();
  const visible = all.filter((m) => !params.channel || m.channel === params.channel);
  const drafts = visible.filter((m) => m.status === 'draft');
  const feed = visible.filter((m) => m.status !== 'draft').reverse();
  const canPost = viewer.role !== 'account_lead';

  const Message = ({ m }: { m: SlackMessage }) => (
    <div style={{ padding: '10px 0' }}>
      <div className="small muted">{m.channel} · {when(m.createdAt)} · {m.status === 'posted' ? 'posted to Slack' : m.status === 'simulated' ? 'shown here (simulated)' : m.status}</div>
      <div style={{ whiteSpace: 'pre-wrap' }}>{m.text}</div>
      {m.link && <Link className="small" href={m.link} style={{ textDecoration: 'underline' }}>Open in Cat&apos;s-Eye</Link>}
      {m.error && <div className="small" style={{ color: 'var(--bad)' }}>{m.error}</div>}
    </div>
  );

  return (
    <>
      <PageTitle title="Slack" sub="Announcements are drafted for you (a deal is signed, somebody is staffed). Nothing is posted until you confirm each message." />
      <div className="chips">
        <Link href="/slack" className={`chip ${!params.channel ? 'on' : ''}`}>All</Link>
        {channels.map((c) => <Link key={c} href={href('/slack', { channel: c })} className={`chip ${params.channel === c ? 'on' : ''}`}>{c}</Link>)}
      </div>
      <div className="grid cols-2">
        <div className="card">
          <h2>Ready to post ({drafts.length})</h2>
          <div className="list">
            {drafts.map((m) => (
              <div key={m.id}>
                <Message m={m} />
                {canPost ? <SlackButtons id={m.id} canPostForReal={slackRealConfigured() && m.channel.startsWith('#')} /> : <span className="small muted">A staffing manager posts this.</span>}
              </div>
            ))}
            {drafts.length === 0 && <p className="muted small">Nothing waiting. Accept a signed deal in the Inbox, or apply a staffing plan, to create one.</p>}
          </div>
          {!slackRealConfigured() && <p className="small muted" style={{ marginTop: 10 }}>Real posting is not configured (SLACK_WEBHOOK_URL). A webhook posts to one channel only; direct messages stay simulated.</p>}
        </div>
        <div className="card">
          <h2>Feed</h2>
          <div className="list">
            {feed.map((m) => <Message key={m.id} m={m} />)}
            {feed.length === 0 && <p className="muted small">Nothing posted yet.</p>}
          </div>
        </div>
      </div>
    </>
  );
}
