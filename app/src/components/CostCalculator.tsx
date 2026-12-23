'use client';

/** Run-cost calculator: usage assumptions and the prices typed from the price list give tokens and dollars per month. */
import { useMemo, useState } from 'react';
import {
  ACTIONS, INDEXING_TOKENS, PILOT_USAGE, TIER_LABEL, monthlyCost, monthlyTokens, monthlyVolumes,
  type ModelTier, type RunAction, type TierPrice, type Usage,
} from '@/domain/run-cost';

const TIERS: ModelTier[] = ['large', 'flash', 'nano', 'embed'];

const USAGE_FIELDS: { key: keyof Usage; label: string; step?: number }[] = [
  { key: 'users', label: 'People using the tool' },
  { key: 'workingDays', label: 'Working days per month' },
  { key: 'chatPerUserPerDay', label: 'Assistant questions per person per day' },
  { key: 'complexShare', label: 'Share needing several tools (0 to 1)', step: 0.05 },
  { key: 'emailsPerWeek', label: 'Emails read in the Inbox per week' },
  { key: 'meetingsPerWeek', label: 'Meeting transcripts read per week' },
  { key: 'smallTasksPerUserPerDay', label: 'Small tasks per person per day' },
  { key: 'searchesPerUserPerDay', label: 'Searches by meaning per person per day' },
];

const compact = (x: number): string => (x >= 1e6 ? `${(x / 1e6).toFixed(1)}M` : x >= 1e3 ? `${Math.round(x / 1e3)}k` : `${Math.round(x)}`);
const dollars = (x: number): string => `$${x.toFixed(x < 10 ? 2 : 0)}`;
const asNumber = (text: string): number => (Number.isFinite(Number(text)) && text.trim() !== '' ? Math.max(0, Number(text)) : 0);

export function CostCalculator() {
  const [usage, setUsage] = useState<Usage>(PILOT_USAGE);
  const [tierOf, setTierOf] = useState<Record<RunAction['id'], ModelTier>>(
    () => Object.fromEntries(ACTIONS.map((a) => [a.id, a.tier])) as Record<RunAction['id'], ModelTier>,
  );
  // Prices stay empty as text until the user types them: the app does not guess Mistral's price list.
  const [prices, setPrices] = useState<Record<ModelTier, { input: string; output: string }>>({
    large: { input: '', output: '' }, flash: { input: '', output: '' }, nano: { input: '', output: '' }, embed: { input: '', output: '' },
  });
  const [fixed, setFixed] = useState<Record<'hosting' | 'login' | 'other', string>>({ hosting: '', login: '', other: '' });

  const volumes = useMemo(() => monthlyVolumes(usage), [usage]);
  const tokens = useMemo(() => monthlyTokens(usage, tierOf), [usage, tierOf]);
  const typedPrices = useMemo(() => {
    const out: Partial<Record<ModelTier, TierPrice>> = {};
    for (const t of TIERS) if (prices[t].input.trim() !== '' || prices[t].output.trim() !== '') out[t] = { input: asNumber(prices[t].input), output: asNumber(prices[t].output) };
    return out;
  }, [prices]);
  const cost = useMemo(() => monthlyCost(tokens, typedPrices), [tokens, typedPrices]);
  const fixedTotal = asNumber(fixed.hosting) + asNumber(fixed.login) + asNumber(fixed.other);
  const missing = TIERS.filter((t) => tokens[t].input + tokens[t].output > 0 && !typedPrices[t]);

  return (
    <div className="grid cols-calc" style={{ alignItems: 'start' }}>
      <div>
        <div className="card" style={{ marginBottom: 14 }}>
          <h2>1. How much is it used?</h2>
          <div className="crumbs">Pilot values to start from. Change them to see the effect.</div>
          {USAGE_FIELDS.map((f) => (
            <label key={f.key} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, padding: '4px 0' }}>
              <span>{f.label}</span>
              <input type="number" min={0} step={f.step ?? 1} value={usage[f.key]} style={{ width: 90 }}
                onChange={(e) => setUsage({ ...usage, [f.key]: asNumber(e.target.value) })} />
            </label>
          ))}
        </div>

        <div className="card">
          <h2>2. What does it cost per million tokens?</h2>
          <div className="crumbs">Type the prices of your Mistral price list, in US dollars per million tokens. Nothing is pre-filled on purpose.</div>
          <div style={{ overflowX: 'auto' }}>
          <table>
            <thead><tr><th>Model</th><th className="num">Input</th><th className="num">Output</th></tr></thead>
            <tbody>
              {TIERS.map((t) => (
                <tr key={t}>
                  <td>{TIER_LABEL[t]}</td>
                  {(['input', 'output'] as const).map((k) => (
                    <td key={k} className="num">
                      <input type="number" min={0} step={0.01} placeholder="$" value={prices[t][k]} style={{ width: 80 }} disabled={t === 'embed' && k === 'output'}
                        aria-label={`${TIER_LABEL[t]} ${k} price per million tokens`}
                        onChange={(e) => setPrices({ ...prices, [t]: { ...prices[t], [k]: e.target.value } })} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          </div>
        </div>
      </div>

      <div>
        <div className="card" style={{ marginBottom: 14 }}>
          <h2>3. Which model for which action?</h2>
          <div style={{ overflowX: 'auto' }}>
            <table>
              <thead><tr><th>Action</th><th className="num">Per month</th><th>Model</th></tr></thead>
              <tbody>
                {ACTIONS.map((a) => (
                  <tr key={a.id}>
                    <td>{a.label}{!a.built && <> <span className="badge info">planned</span></>}</td>
                    <td className="num">{compact(volumes[a.id])}</td>
                    <td>
                      <select value={tierOf[a.id]} aria-label={`Model for ${a.label}`} disabled={a.tiers.length === 1}
                        onChange={(e) => setTierOf({ ...tierOf, [a.id]: e.target.value as ModelTier })}>
                        {a.tiers.map((t) => <option key={t} value={t}>{TIER_LABEL[t]}</option>)}
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="card" style={{ marginBottom: 14 }}>
          <h2>4. Tokens and cost per month</h2>
          <div style={{ overflowX: 'auto' }}>
          <table>
            <thead><tr><th>Model</th><th className="num">Tokens in</th><th className="num">Tokens out</th><th className="num">Cost</th></tr></thead>
            <tbody>
              {TIERS.map((t) => (
                <tr key={t}>
                  <td>{TIER_LABEL[t]}</td>
                  <td className="num">{compact(tokens[t].input)}</td>
                  <td className="num">{compact(tokens[t].output)}</td>
                  <td className="num">{cost.perTier[t] === null ? <span className="muted">enter a price</span> : dollars(cost.perTier[t] as number)}</td>
                </tr>
              ))}
              <tr>
                <td><b>Models, total</b></td><td /><td />
                <td className="num"><b>{Object.keys(typedPrices).length === 0 ? '—' : dollars(cost.total)}</b></td>
              </tr>
            </tbody>
          </table>
          </div>
          {missing.length > 0 && Object.keys(typedPrices).length > 0 && (
            <div className="crumbs">The total leaves out: {missing.map((t) => TIER_LABEL[t]).join(', ')} (no price typed).</div>
          )}
          <div className="crumbs">One-off: turning profiles and missions into vectors is about {compact(INDEXING_TOKENS)} tokens on the embedding model, paid once.</div>
        </div>

        <div className="card">
          <h2>5. The rest of the monthly bill</h2>
          <div className="crumbs">Not tokens. Type what your plans cost; this page does not know them.</div>
          {([['hosting', 'Hosting (Railway: app and database volume)'], ['login', 'Login service (Clerk)'], ['other', 'Other (domain, monitoring)']] as const).map(([key, label]) => (
            <label key={key} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, padding: '4px 0' }}>
              <span>{label}</span>
              <input type="number" min={0} placeholder="$" value={fixed[key]} style={{ width: 90 }} onChange={(e) => setFixed({ ...fixed, [key]: e.target.value })} />
            </label>
          ))}
          <div style={{ marginTop: 10, fontSize: 18 }}>
            <b>Total per month: {Object.keys(typedPrices).length === 0 && fixedTotal === 0 ? '—' : dollars(cost.total + fixedTotal)}</b>
            {Object.keys(typedPrices).length > 0 && users(usage) > 0 && <span className="muted"> · {dollars((cost.total + fixedTotal) / users(usage))} per person</span>}
          </div>
        </div>
      </div>
    </div>
  );
}

const users = (u: Usage): number => u.users;
