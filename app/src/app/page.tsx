/** Landing page: what Cat's-Eye is, and the three ways into the demo (one per role). */
import { EnterButton } from '@/components/EnterButton';
import { getIndex } from '@/db/repository';
import type { Role } from '@/domain/types';
import { ROLE_LABEL } from '@/lib/session';
import './landing.css';

export const dynamic = 'force-dynamic';

const PLAYERS: { role: Role; pitch: string }[] = [
  { role: 'leadership', pitch: 'The whole company at a glance: staffing rate, revenue, 12-month forecast. Never a single person.' },
  { role: 'staffing_manager', pitch: 'Your location: who is free, who fits an open role, who leaves a mission soon.' },
  { role: 'account_lead', pitch: 'Your clients: are the missions staffed, what ends soon, what to ask for.' },
];

const LEVELS = [
  ['Planning', 'A timeline of everyone, with who is free between two dates.'],
  ['Match score', 'Skills, level, time zone and availability, explained line by line.'],
  ['Alerts that ask', 'An alert can ask the account lead on Slack, then wait for the answer.'],
  ['Forecast', 'Twelve months ahead: demand, and the hiring it calls for.'],
  ['Assistant', 'Ask in plain words. It only sees what your role may see.'],
];

export default function Landing() {
  const users = getIndex().snapshot.users;

  return (
    <main className="lp">
      <header className="lp-top">
        <img src="/logo.svg" alt="" width={40} height={40} className="lp-px" />
        <span className="lp-brand">CAT&apos;S-EYE</span>
        <span className="lp-credit">1 PLAYER &middot; DEMO</span>
      </header>

      <section className="lp-hero">
        <div>
          <h1 className="lp-title">CAT&apos;S<br />EYE</h1>
          <p className="lp-tagline">See who is free, who fits, and what is coming.<span className="lp-cursor">_</span></p>
          <p className="lp-sub">The staffing tool for Forward Deployed Engineers.</p>
        </div>
        <img src="/cat.svg" alt="A black pixel cat with two orange eyes" width={330} height={255} className="lp-px lp-cat" />
      </section>

      <section>
        <h2 className="lp-h2">&gt; CHOOSE YOUR PLAYER</h2>
        <div className="lp-players">
          {PLAYERS.map(({ role, pitch }) => {
            const user = users.find((u) => u.role === role);
            if (!user) return null;
            return (
              <article key={role} className="lp-card">
                <h3>{ROLE_LABEL[role]}</h3>
                <p>{pitch}</p>
                <p className="lp-who">Playing as {user.name}</p>
                <EnterButton userId={user.id} label="START ▶" />
              </article>
            );
          })}
        </div>
      </section>

      <section>
        <h2 className="lp-h2">&gt; LEVELS</h2>
        <div className="lp-levels">
          {LEVELS.map(([name, text], i) => (
            <div key={name} className="lp-level">
              <span className="lp-num">LV.{String(i + 1).padStart(2, '0')}</span>
              <b>{name}</b>
              <span>{text}</span>
            </div>
          ))}
        </div>
      </section>

      <footer className="lp-foot">
        SYNTHETIC DATA ONLY &middot; EMAILS AND SLACK MESSAGES ARE SIMULATED, NOTHING LEAVES THE APP
      </footer>
    </main>
  );
}
