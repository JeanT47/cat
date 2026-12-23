# Cat's-Eye - product README

This is the README that would travel with the product when it ships. It says what Cat's-Eye is, how to install and configure it, what is safe to rely on, and what must change before real data goes in.

> **Status today: a working demo on synthetic data.** Sections 5 and 6 list what is demo-grade and what must be done before production.

## 1. What it is

Cat's-Eye is a staffing tool for companies that place Forward Deployed Engineers with clients across locations and time zones. It answers three questions every week: who is free, who is the best fit for an open role, and what needs attention now.

- **Home page = the assistant.** It lists what matters today (each item opens the right page) and answers free questions.
- **Three roles**, each with its own view and rights: Leadership, Staffing manager (one per location), Account lead.
- **Dashboards and alerts:** staffing rate, revenue and margin against targets, 17 alert rules with editable thresholds.
- **Planning:** a timeline per person, by team, client, seniority or time zone, with zoom, filters and colour codes.
- **Requests, plans and proposals:** an account lead asks for staffing, a staffing manager prepares a plan, a person confirms. The assistant proposes; it never changes staffing by itself.
- **Inputs and outputs:** meeting transcripts and emails become proposals; Slack and email messages are drafted for confirmation. See "Connectors" in the app.

## 2. What you need

| Item | Version / note |
|---|---|
| Node.js | 20 or later |
| Disk | One SQLite file, a few MB for 400 people and 350 deals |
| Language model | A Mistral API key (optional: without it, everything but chat and text reading works) |
| Email | A Resend key and a verified domain (optional) |
| Slack | An incoming webhook for one channel (optional, needs your security approval) |

## 3. Install and run

```bash
cd app
npm install
npm run seed        # demo data only: builds data/cats-eye.db
npm run prod        # builds and serves on http://localhost:3100
```

`npm run dev` is for development (pages compile on first visit). `npm test` runs the tests; `npm run typecheck` checks the types.

## 4. Configure

Copy `app/.env.example` to `app/.env.local` and fill in what you use. Never commit it and never paste keys in a chat.

| Setting | Effect |
|---|---|
| `MISTRAL_API_KEY`, `MISTRAL_MODEL` | Assistant, skills, reading of texts |
| `RESEND_API_KEY`, `EMAIL_FROM` (or `FROM_EMAIL`), `TEST_EMAIL_TO` | Real email; in this version it goes to the test inbox only |
| `SLACK_WEBHOOK_URL` | Real post to one Slack channel, after a confirmation |
| `STAFFING_DB` | Path of the SQLite file |

The **Connectors** page (Leadership) shows which settings are present and how to switch each tool on. It never shows a value.

## 5. What is safe to rely on

- **Rights are enforced on the server**, in one place, for every page and every assistant tool. The assistant never sees more than the person asking. Cost and margin are Leadership only; deal values are never shown to a staffing manager.
- **Nothing changes without a person.** Meetings and emails become proposals; staffing changes only through "Apply" on a plan, after a confirmation. Every write is recorded in an audit log.
- **Messages are drafts first.** Email: draft, simulated, then a real test send to one inbox. Slack: draft, simulated feed, then a real post to one channel. Direct messages are never really sent.

## 6. Before real data goes in (production checklist)

| Area | Today (demo) | To do |
|---|---|---|
| Sign-in | A persona switcher with an unsigned cookie | Single sign-on (company identity provider), signed sessions, roles from the directory |
| Data | Synthetic data seeded into a local SQLite file | Sync people and leave from the HR tool, deals from the sales CRM / ERP (one way) |
| Database | SQLite file | A managed database (the SQL is plain; Postgres is the planned target), backups, migrations |
| Secrets | `.env.local` file | A secrets manager; keys rotated if ever exposed |
| Connectors | Pasted texts, simulated Slack and email | Zoom / Teams transcripts, Slack bot, mail box, with the approval of your security and legal teams (recording policy, data classification) |
| Language model | Tested with a stub model only | Test with the real model on real examples; decide what data may be sent to the provider |
| Operations | Single process | Logging, monitoring, rate limits, a deployment pipeline |
| Review | Tests on the domain logic and main flows | A security review and a test of every role's rights on real data |

## 7. Where to read more

| Document | Content |
|---|---|
| `README.md` | Master list of decisions and the document index |
| `01_functional_objective.md`, `03_roles_and_leadership.md` | What it does and who sees what |
| `02_technical_architecture.md`, `08_api_and_code_reference.md` | How it is built, pages, API, code map, known limitations |
| `05_alerts.md`, `06_dashboards.md` | Alerts and dashboards |
| `app/README.md` | Day-to-day developer guide |
| `TODO.md` | What is left |
