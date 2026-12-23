import { CostCalculator } from '@/components/CostCalculator';
import { PageTitle } from '@/components/ui';
import { num } from '@/lib/format';
import { requireRole } from '@/lib/session';
import { ACTIONS, TIER_LABEL } from '@/domain/run-cost';

export default async function RunCosts() {
  await requireRole('leadership');
  return (
    <>
      <PageTitle title="Run cost" sub="What it costs to keep the tool running, and why. Token counts are measured on the app's own prompts; prices are yours to type." />

      <div className="card" style={{ marginBottom: 14 }}>
        <h2>Where the money goes</h2>
        <ul>
          <li><b>Language models</b>: Mistral charges per token, a token being about four characters, with one price for what we send (input) and a higher one for what the model writes (output). This is the part that grows with use.</li>
          <li><b>Search by meaning</b> (embeddings, built): very cheap. Profiles, roles and missions are converted once (about 106,000 tokens), then only what changed, and a search costs about 20 tokens.</li>
          <li><b>Forecast</b>: the built-in model costs nothing. Timestral would run on our own CPU, so it costs hosting, not tokens (and is off until licensed).</li>
          <li><b>Everything else</b>: hosting, database storage, login service, domain. A fixed monthly amount, not linked to use.</li>
          <li><b>Pages, alerts, planning, dashboards and the match score</b> are plain code: they cost no tokens, however much they are used.</li>
        </ul>
      </div>

      <div className="card" style={{ marginBottom: 14 }}>
        <h2>Tokens per action</h2>
        <div className="crumbs">Estimates (characters / 4, about +/- 30%). The exact numbers will come from the usage field of each Mistral answer once the key is set and usage is logged.</div>
        <div style={{ overflowX: 'auto' }}>
          <table>
            <thead><tr><th>Action</th><th className="num">In</th><th className="num">Out</th><th>Model</th><th>Why this many</th></tr></thead>
            <tbody>
              {ACTIONS.map((a) => (
                <tr key={a.id}>
                  <td><b>{a.label}</b></td>
                  <td className="num">{num(a.input)}</td>
                  <td className="num">{num(a.output)}</td>
                  <td>{TIER_LABEL[a.tier].split(' (')[0]}</td>
                  <td>{a.why}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="crumbs">
          Why input is so much larger than output: every call resends the rules, the tool descriptions (~980 tokens), the earlier questions (up to 20 messages) and the tool answers.
          The assistant stops after 5 rounds. A long conversation, a complex question or a meeting transcript is what makes a call expensive.
        </div>
      </div>

      <CostCalculator />

      <div className="card" style={{ marginTop: 14 }}>
        <h2>How to keep it low</h2>
        <ul>
          <li>Use Flash or Nano for short tasks and Large only for the chat, where tool use must be reliable. Test each on real examples before switching.</li>
          <li>Cap the length of what is sent (history, pasted text) and the number of questions per person per day.</li>
          <li>Log the tokens of every call (not done yet) and review the bill monthly against this page.</li>
          <li>Keep the tool answers short: the app already limits each answer to a few rows.</li>
        </ul>
      </div>
    </>
  );
}
