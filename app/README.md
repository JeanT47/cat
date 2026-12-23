# Cat's-Eye app

Staffing tool for Forward Deployed Engineers. **All data is synthetic.** Specifications are in the parent folder.

## Run it

```bash
cd /shared/perso/jean/projects/staffing2027/app
npm install
npm run seed      # builds data/cats-eye.db with fake data (same result every time, ~5 s)
npm run dev       # http://localhost:3100 (development: each page is compiled on first visit, so clicks can be slow)
npm run prod      # same address, but built first: pages open in about 0.1 s. Use this for demos
npm test          # domain and assistant-tool tests
npm run typecheck
```

"Today" in the demo is fixed to **2027-01-11** (`src/seed/config.ts`), so the numbers do not drift.
Use the "Viewing as" menu (top right) to switch between the three roles. Re-running `npm run seed` resets everything, including requests, drafts and skills created while testing. Stop `npm run dev` before re-seeding, then start it again.

## Keys (optional)

Run `cp .env.example .env.local`, open `.env.local` in your editor and fill in what you want to use, then restart `npm run dev`. Never commit it, never paste keys in chat.

| Variable | Enables | Without it |
|---|---|---|
| `MISTRAL_API_KEY` (+ `MISTRAL_MODEL`) | Assistant, skills, reading emails/transcripts | Pages show "not configured"; everything else works |
| `RESEND_API_KEY`, `EMAIL_FROM` (or `FROM_EMAIL`), `TEST_EMAIL_TO` | Real test email, always sent to `TEST_EMAIL_TO` only | Emails stay drafts or "simulated" |
| `SLACK_WEBHOOK_URL` | Real post to one Slack channel (after a confirmation) | Slack messages stay drafts or the simulated feed |

## Where things are

| Folder | Content |
|---|---|
| `src/domain/` | Business logic with no I/O: capacity, staffing rate, revenue, match score, forecast, alerts, targets. Tested. |
| `src/db/` | `schema.sql`, SQLite client, `repository.ts` (reads), `store.ts` (every write, with audit log) |
| `src/seed/` | Fake data generator and planted scenarios |
| `src/services/` | What pages need: view models, rights (`rights.ts`), plans, email, Slack, briefing, inbox |
| `src/llm/` | Mistral adapter, tools, assistant loop, built-in skills |
| `src/components/`, `src/app/` | UI and routes (pages stay thin) |

## Safety rules built in

- **Rights are enforced on the server**, in `services/rights.ts`, for pages and for every assistant tool. The assistant never sees more than the person asking.
- **The assistant cannot change staffing.** It can only propose a request; a human accepts it in the Inbox. Staffing is changed only by "Apply" on a staffing plan, after a confirmation.
- **A skill can only narrow rights**: it runs with the tools of the caller's role, and nobody can give a skill a tool their own role lacks.
- **Slack**: a message is a draft, then simulated in the app, then (with a webhook and a confirmation) posted to one channel. Direct messages to staffed people are never really sent.
- **Emails**: draft, simulated, or a real test send to the configured test inbox after a confirmation for that message.
