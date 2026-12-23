import Link from 'next/link';
import { AlertActions } from '@/components/AlertActions';
import { RuleForm } from '@/components/RuleForm';
import { PageTitle, SeverityBadge } from '@/components/ui';
import { listAudit, loadRuleSettings } from '@/db/store';
import { RULES } from '@/domain/alerts/rules';
import { flatten, href } from '@/lib/format';
import { getViewer } from '@/lib/session';
import { alertsFor, countByLevel } from '@/services/alerts';

const MAX_SHOWN = 60;
const TABS = [
  { key: 'open', label: 'Open alerts' },
  { key: 'hidden', label: 'Snoozed and dismissed' },
  { key: 'rules', label: 'Rules and thresholds' },
  { key: 'history', label: 'History' },
];

export default async function AlertsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const viewer = await getViewer();
  const params = flatten(await searchParams);
  const tab = TABS.find((t) => t.key === params.tab)?.key ?? 'open';

  return (
    <>
      <PageTitle title="Alerts" sub="Things that need attention, with the proof and a suggested next step. Acknowledging only affects your own view." />
      <div className="chips">
        {TABS.map((t) => <Link key={t.key} href={href('/alerts', { tab: t.key })} className={`chip ${t.key === tab ? 'on' : ''}`}>{t.label}</Link>)}
      </div>
      {tab === 'rules' ? <RulesTab editable={viewer.role === 'leadership'} />
        : tab === 'history' ? <HistoryTab />
        : <AlertList viewer={viewer} hiddenOnes={tab === 'hidden'} severity={params.severity} rule={params.rule} />}
    </>
  );
}

function AlertList({ viewer, hiddenOnes, severity, rule }: { viewer: Awaited<ReturnType<typeof getViewer>>; hiddenOnes: boolean; severity?: string; rule?: string }) {
  const all = alertsFor(viewer, { includeHidden: true });
  const hiddenState = (a: (typeof all)[number]) => a.state?.status === 'dismissed' || a.state?.status === 'snoozed';
  const base = all.filter((a) => (hiddenOnes ? hiddenState(a) : !hiddenState(a)));
  const counts = countByLevel(base);
  const shown = base.filter((a) => (!severity || a.severity === severity) && (!rule || a.ruleId === rule));
  const tab = hiddenOnes ? 'hidden' : 'open';

  return (
    <>
      <div className="chips">
        <Link href={href('/alerts', { tab, rule })} className={`chip ${!severity ? 'on' : ''}`}>All ({base.length})</Link>
        {(['critical', 'warning', 'info'] as const).map((s) => (
          <Link key={s} href={href('/alerts', { tab, severity: s, rule })} className={`chip ${severity === s ? 'on' : ''}`}>{s} ({counts[s]})</Link>
        ))}
        <span className="small muted">Rule:</span>
        {RULES.filter((r) => r.audience.includes(viewer.role)).map((r) => (
          <Link key={r.id} href={href('/alerts', { tab, severity, rule: rule === r.id ? undefined : r.id })} className={`chip ${rule === r.id ? 'on' : ''}`}>{r.title}</Link>
        ))}
      </div>
      {shown.length === 0 && <div className="card muted">Nothing here.</div>}
      {shown.slice(0, MAX_SHOWN).map((a) => (
        <div className="card" key={a.key} style={{ marginBottom: 10 }}>
          <div className="row" style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <div>
              <SeverityBadge severity={a.severity} /> <b>{a.title}</b>
              {a.state?.status === 'acknowledged' && <span className="small muted"> · acknowledged</span>}
              {a.state?.status === 'snoozed' && <span className="small muted"> · snoozed until {a.state.snoozedUntil}</span>}
            </div>
            <span className="small muted">{a.date}</span>
          </div>
          <p className="small">{a.detail}</p>
          {a.evidence.length > 0 && (
            <table className="small"><tbody>{a.evidence.map((e, i) => <tr key={`${i}-${e.label}`}><td className="muted">{e.label}</td><td>{e.value}</td></tr>)}</tbody></table>
          )}
          {a.suggestion && <p className="small"><b>Suggested:</b> {a.suggestion}</p>}
          <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
            {a.link && <Link className="btn small primary" href={a.link}>Open</Link>}
            <Link className="btn small" href={`/home?q=${encodeURIComponent(`Help me with this alert: ${a.title}. ${a.detail}`)}`}>Ask the assistant</Link>
            <AlertActions alertKey={a.key} hidden={hiddenOnes} />
          </div>
        </div>
      ))}
      {shown.length > MAX_SHOWN && <p className="muted small">Showing the first {MAX_SHOWN} of {shown.length}. Use the filters to narrow down.</p>}
    </>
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
