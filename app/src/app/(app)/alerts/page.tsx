import Link from 'next/link';
import { AlertActions } from '@/components/AlertActions';
import { RuleForm } from '@/components/RuleForm';
import { PageTitle, SeverityBadge } from '@/components/ui';
import { getIndex } from '@/db/repository';
import { listAudit, loadRuleSettings } from '@/db/store';
import { RULES } from '@/domain/alerts/rules';
import { ARCHIVE_AFTER_DAYS, NO_REPLY_DAYS, STAGE_LABEL, type AlertStage } from '@/domain/alerts/workflow';
import { flatten, href } from '@/lib/format';
import { getViewer } from '@/lib/session';
import { proposedAsk } from '@/services/alert-actions';
import { alertsFor, countByLevel, type AlertView } from '@/services/alerts';

const MAX_SHOWN = 60;
const TABS = [
  { key: 'open', label: 'Open alerts' },
  { key: 'hidden', label: 'Snoozed and dismissed' },
  { key: 'closed', label: 'Resolved and archived' },
  { key: 'rules', label: 'Rules and thresholds' },
  { key: 'history', label: 'History' },
];

export default async function AlertsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const viewer = await getViewer();
  const params = flatten(await searchParams);
  const tab = TABS.find((t) => t.key === params.tab)?.key ?? 'open';

  return (
    <>
      <PageTitle title="Alerts" sub="Things that need attention, with the proof and a suggested next step. The status is shared: everybody who sees an alert sees who is on it and what was asked." />
      <div className="chips">
        {TABS.map((t) => <Link key={t.key} href={href('/alerts', { tab: t.key })} className={`chip ${t.key === tab ? 'on' : ''}`}>{t.label}</Link>)}
      </div>
      {tab === 'rules' ? <RulesTab editable={viewer.role === 'leadership'} />
        : tab === 'history' ? <HistoryTab />
        : <AlertList viewer={viewer} view={tab as AlertView} severity={params.severity} rule={params.rule} stage={params.stage} />}
    </>
  );
}

const OPEN_STAGES: AlertStage[] = ['new', 'seen', 'waiting', 'replied', 'no_reply'];
const ARCHIVE_NOTE: Record<string, string> = { cleared: 'archived automatically: the cause is gone', aged: `archived automatically after ${ARCHIVE_AFTER_DAYS} days` };

function AlertList({ viewer, view, severity, rule, stage }: { viewer: Awaited<ReturnType<typeof getViewer>>; view: AlertView; severity?: string; rule?: string; stage?: string }) {
  const base = alertsFor(viewer, view);
  const counts = countByLevel(base);
  const shown = base.filter((a) => (!severity || a.severity === severity) && (!rule || a.ruleId === rule) && (!stage || a.stage === stage));
  const users = getIndex().snapshot.users;
  const nameOf = (id?: string) => (id === 'system' ? 'the system' : users.find((u) => u.id === id)?.name ?? id ?? '');
  const link = (extra: Record<string, string | undefined>) => href('/alerts', { tab: view, severity, rule, stage, ...extra });

  return (
    <>
      <div className="chips">
        <Link href={link({ severity: undefined })} className={`chip ${!severity ? 'on' : ''}`}>All ({base.length})</Link>
        {(['critical', 'warning', 'info'] as const).map((s) => (
          <Link key={s} href={link({ severity: s })} className={`chip ${severity === s ? 'on' : ''}`}>{s} ({counts[s]})</Link>
        ))}
        <span className="small muted">Rule:</span>
        {RULES.filter((r) => r.audience.includes(viewer.role)).map((r) => (
          <Link key={r.id} href={link({ rule: rule === r.id ? undefined : r.id })} className={`chip ${rule === r.id ? 'on' : ''}`}>{r.title}</Link>
        ))}
      </div>
      {view === 'open' && (
        <div className="chips">
          <span className="small muted">Status:</span>
          <Link href={link({ stage: undefined })} className={`chip ${!stage ? 'on' : ''}`}>Any</Link>
          {OPEN_STAGES.map((s) => (
            <Link key={s} href={link({ stage: stage === s ? undefined : s })} className={`chip ${stage === s ? 'on' : ''}`}>{STAGE_LABEL[s]} ({base.filter((a) => a.stage === s).length})</Link>
          ))}
        </div>
      )}
      {shown.length === 0 && <div className="card muted">Nothing here.</div>}
      {shown.slice(0, MAX_SHOWN).map((a) => {
        const ask = proposedAsk(viewer, a);
        return (
          <div className="card" key={a.key} style={{ marginBottom: 10 }}>
            <div className="row" style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
              <div>
                <SeverityBadge severity={a.severity} /> <b>{a.title}</b>
                <span className={`chip ${a.stage === 'replied' || a.stage === 'no_reply' ? 'on' : ''}`} style={{ marginLeft: 8, fontSize: 11 }}>{STAGE_LABEL[a.stage]}</span>
              </div>
              <span className="small muted">{a.date}</span>
            </div>
            <p className="small">{a.detail}</p>
            {a.evidence.length > 0 && (
              <table className="small"><tbody>{a.evidence.map((e, i) => <tr key={`${i}-${e.label}`}><td className="muted">{e.label}</td><td>{e.value}</td></tr>)}</tbody></table>
            )}
            {a.suggestion && <p className="small"><b>Suggested:</b> {a.suggestion}</p>}
            <FollowUp item={a} nameOf={nameOf} />
            <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
              {a.link && <Link className="btn small primary" href={a.link}>Open</Link>}
              <Link className="btn small" href={`/home?q=${encodeURIComponent(`Help me with this alert: ${a.title}. ${a.detail}`)}`}>Ask the assistant</Link>
              <AlertActions
                alertKey={a.key} stage={a.stage}
                ask={ask && { recipientName: ask.recipientName, text: ask.text }}
                pending={a.ask && { id: a.ask.id, replyText: a.ask.replyText, suggestion: a.ask.proposal }}
              />
            </div>
          </div>
        );
      })}
      {shown.length > MAX_SHOWN && <p className="muted small">Showing the first {MAX_SHOWN} of {shown.length}. Use the filters to narrow down.</p>}
    </>
  );
}

/** Owner, note, and the question asked with its answer: what was done about the alert so far. */
function FollowUp({ item, nameOf }: { item: Awaited<ReturnType<typeof alertsFor>>[number]; nameOf: (id?: string) => string }) {
  const { case: c, ask } = item;
  if (!c && !ask) return null;
  const who = nameOf(c?.ownerId ?? c?.updatedBy);
  const line: Record<string, string> = {
    seen: `${who} has seen it`,
    waiting: `${who} is waiting for an answer`,
    replied: `${who} asked, and an answer is in: decide what to do`,
    no_reply: `${who} asked, and nobody answered`,
    snoozed: `${who} snoozed it until ${c?.snoozedUntil}`,
    dismissed: `${who} dismissed it`,
    resolved: `${who} resolved it`,
    archived: c?.archiveReason ? ARCHIVE_NOTE[c.archiveReason] : 'archived',
  };
  return (
    <div className="small" style={{ background: 'var(--brand-soft)', borderRadius: 8, padding: '8px 10px', margin: '6px 0' }}>
      {c && <div><b>{line[item.stage]}</b>{c.note ? ` · ${c.note}` : ''}</div>}
      {ask && (
        <>
          <div>Asked {nameOf(ask.recipientId)} on Slack on {ask.askedOn} (simulated){!ask.replyText && item.stage !== 'no_reply' && `, answer expected by ${ask.dueDate}`}
            {item.stage === 'no_reply' && <b style={{ color: 'var(--bad)' }}>, no answer after {NO_REPLY_DAYS} days</b>}</div>
          {ask.replyText && (
            <div style={{ whiteSpace: 'pre-wrap' }}>Answer ({ask.repliedOn}): “{ask.replyText}”
              {ask.proposal && <div className="muted">Suggestion: {ask.proposal.summary} ({ask.proposal.outcome.replace('_', ' ')}). You decide.</div>}</div>
          )}
        </>
      )}
    </div>
  );
}

function RulesTab({ editable }: { editable: boolean }) {
  const settings = loadRuleSettings();
  return (
    <>
      <p className="muted small">{editable ? 'Changing a threshold recomputes the alerts for everyone.' : 'Only Leadership can change thresholds.'}</p>
      {RULES.map((r) => (
        <RuleForm key={r.id} id={r.id} title={r.title} description={r.description} editable={editable} paramLabels={r.paramLabels}
          enabled={settings[r.id]?.enabled ?? true} params={{ ...r.params, ...settings[r.id]?.params }} />
      ))}
    </>
  );
}

function HistoryTab() {
  const rows = listAudit(200).filter((r) => r.action.startsWith('alert'));
  return (
    <div className="card">
      <table>
        <thead><tr><th>When</th><th>Who</th><th>What</th><th>Alert or rule</th></tr></thead>
        <tbody>
          {rows.map((r, i) => <tr key={i}><td>{r.at.slice(0, 16).replace('T', ' ')}</td><td>{r.actor}</td><td>{r.action}</td><td>{r.entity}</td></tr>)}
          {rows.length === 0 && <tr><td colSpan={4} className="muted">No action yet.</td></tr>}
        </tbody>
      </table>
    </div>
  );
}
