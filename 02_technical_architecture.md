# Cat's-Eye (Staffing 2027) — Technical architecture

Status: **PROPOSAL v0.1 — options and recommendations, nothing is decided and nothing is built.**
Companion document: `01_functional_objective.md`.

---

## 1. Architecture principles

1. **One source of truth** (a relational database); dashboards, chat and agent all read it through the same service layer.
2. **Reproducible fake data**: a seeded generator rebuilds the whole demo with one command.
3. **Business logic outside the UI and outside the LLM**: matching, KPIs and forecasts are plain, tested functions. The LLM (V2) calls them as tools — it never computes numbers itself.
4. **Time zones**: store instants in UTC, store each location's IANA zone (e.g. `Europe/Paris`); staffing itself is day-granular.
5. **Every write is audited** (who / what / when / why) — required before V3.
6. **Incremental**: the V0 design must not block V1–V3 (event/audit tables and a tool layer are planned from the start).

## 2. Big picture

```
 V1 sources            ┌──────────────────────────────┐
 (email, transcripts)──►  Ingestion & extraction      │  (V1)
                       └──────────────┬───────────────┘
                                      │ proposed changes (to confirm)
┌─────────────┐   ┌───────────────────▼───────────────────────┐
│ Fake data   │──►│  Database (relational)                    │
│ generator   │   │  people · clients · deals · assignments   │
└─────────────┘   │  skills · locations · audit_log           │
                  └───────────────────┬───────────────────────┘
                                      │
                  ┌───────────────────▼───────────────────────┐
                  │  Domain / service layer (pure functions)  │
                  │  availability · match score · KPIs ·      │
                  │  roll-off forecast · (write ops, V3)      │
                  └───────┬─────────────────────┬─────────────┘
                          │ REST / server       │ tool interface (V2/V3)
                  ┌───────▼───────┐     ┌───────▼───────────────┐
                  │ Web app       │     │ LLM layer + roles     │
                  │ dashboards    │     │ chat → tools → answer │
                  └───────────────┘     └───────────────────────┘
```

## 3. Stack options (to decide)

### 3.1 Application / front end

| Option | Description | Pros | Cons |
|---|---|---|---|
| **A. New Next.js app reusing the em-AI front-end stack** *(recommended)* | em-AI is Next.js 15 + React 18 + Tailwind 4 + shadcn/base-ui + Recharts + Clerk (auth, roles) + Mistral and Anthropic SDKs + MCP servers, deployed on Railway | Same look and components; auth and role model already solved (needed for V2's 3 roles); chat UI, charts, MCP pattern ready for V2/V3 | Heavier than a notebook for a V0 demo; TypeScript for domain logic |
| B. Python backend (FastAPI) + em-AI front end | Domain logic in Python, UI from em-AI | Python for data generation / forecasting; strong data libs | Two languages and two deployments |
| C. Streamlit / notebook | Fastest V0 | Very quick | Throw-away; poor fit for roles, chat and agent |

**Recommendation: A**, as a **separate app in `projects/staffing2027/`** (not inside the em-AI repo), copying or extracting the needed UI components. em-AI stays untouched. Option B is the fallback if you prefer Python for the forecasting logic.

### 3.2 Database

| Option | Pros | Cons |
|---|---|---|
| **SQLite file (V0) → Postgres (V1+)** *(recommended)* | Zero setup for V0, demo is a single file, seeds rebuild it; same SQL via an ORM (Drizzle or Prisma) lets us move to Postgres for ingestion, concurrency and Railway | One migration step later |
| Postgres from day 1 | One engine throughout; matches Railway | Needs a running DB even for a demo |
| DuckDB | Great for analytics | Weak for transactional writes (V3) |

Google Sheets is **not** proposed as the database (no integrity, no audit, weak for writes).

### 3.2b App shell and branding (name **Cat's-Eye**, orange)
- **Name:** Cat's-Eye. **Colour:** orange as the brand colour; status colours (green / amber / red) kept distinct, always with icon or label. Details in `06_dashboards.md`.
- **em-AI-style layout**: chat assistant (V2+) next to **fixed dashboards per persona** (see `06_dashboards.md`): Leadership = *Staffing* and *Revenue* tabs; Staffing manager = *Opportunities & forecast*; Account lead = *My clients* page with chat. Common pages: People, Deals & pipeline, Match, **Alerts** (see `05_alerts.md`).
- The same persona decides the default dashboard, the visible menu items, the data rights and the assistant's behaviour.
- In V0 there is no chat: persona dashboards and the Alerts page only; the chat is added in V2 on the same service layer.

### 3.3 Auth and roles
Reuse **Clerk** (as in em-AI): role stored in user metadata; a single permission map (`role → allowed views / tools`). In V0 there is no login needed locally; roles become real in V2.

### 3.4 LLM layer (V2/V3) — built on **skills**
- **LLM provider: Mistral** (decision from review). The Mistral SDK is already used in em-AI. Calls go through one thin provider adapter, so the model can be changed without touching skills or tools; the exact Mistral model is chosen at build time (it must support function calling). Tool use / function calling. The service-layer functions are the **tools** (`get_staffing_rate`, `find_candidates`, `get_rolloffs`, …); in V3 write tools (`propose_assignment`, `apply_assignment`) sit behind a **propose → confirm → apply** flow.
- **Skills** are the unit users see: a named capability = instructions + the tools it may use + the roles allowed to run it (e.g. *"Check staffing feasibility for a client request"*, *"Weekly roll-off review"*, *"Leadership revenue briefing"*). Users can **create new skills** (stored in the database, versioned, draft → published).
- **Rights follow the user's role** (Account lead / Staffing manager / Leadership, see `03_roles_and_leadership.md`): a skill always runs with the **caller's** rights, never more; a user cannot give a skill a tool or data they do not hold themselves. Write tools exist only for the Staffing manager (V3).
- One persona (system prompt) per role.
- Tools are declared as plain function definitions; exposing them as an **MCP server** (em-AI's `mcp-servers/` pattern) is optional and decided later.
- The API key lives only in an environment variable. V0 to V3 on synthetic data only: sending real people or client data to any external LLM provider would need prior approval.
- Numbers shown in answers come from tool results; the model explains, it does not calculate.

### 3.5 Ingestion (V1)
- Input: forwarded emails (`.eml`/text) and meeting transcripts (text files first; mailbox connectors later).
- LLM extraction into a strict schema (client, dates, roles, skills, confidence) → stored as **`proposed_changes`** with the source excerpt → a human accepts / edits / rejects.
- Never auto-writes into the main tables.
- Governance: real emails and transcripts may contain confidential content — V1 starts on **synthetic emails only**; anything real needs a separate approval.

## 4. Data model (logical)

Four functional "databases" from the brief, implemented as **one schema** (so joins and consistency are simple). *Option: keep contracts and pipeline as two tables instead of one `deals` table — to validate.*

### 4.1 Reference
- `locations` — id, city, country, `tz` (IANA), working_hours_start/end
- `skills` — id, name (product, back end, front end, cybersecurity, on-premise, …)
- `sectors` — id, name (banking, insurance, energy, public, …)

### 4.2 DB 1 — Ops data
- `people` — id, name, email, location_id, function, **seniority** (junior / mid / senior / manager / partner), years_experience, background (text), hire_date, status
- `person_skills` — person_id, skill_id, level (1–5)
- `person_sectors` — person_id, sector_id, years
- `absences` — person_id, start, end, type (leave, training…)

### 4.3 DB 2 & 3 — Clients, contracts, pipeline
- `clients` — id, fictional name, sector_id, size_band (SMB / mid / enterprise), hq_location / tz
- `deals` — id, client_id, name, **status** (`lead` → `proposal` → `negotiation` → `signed` → `active` → `completed` / `lost`), value_usd, days_sold, start, end, delivery_mode (remote / on-site / hybrid), delivery_tz, probability, owner_location_id
- `deal_roles` — id, deal_id, required_seniority, required_skill_id, min_level, sector_pref, fte, days
  - Pipeline = deals with status before `signed`; contracts = `signed` and after.

### 4.4 DB 4 — Current activity and predictions
- `assignments` — id, person_id, deal_role_id, start, end, allocation_pct
- `forecasts` — computed: deal_id, predicted_end, extension_probability, model_version, computed_at
- `audit_log` — id, actor, action, entity, before/after (JSON), reason, timestamp *(used from V3, created in V0)*
- `proposed_changes` — *(V1)* source, extracted JSON, status

### 4.5 Cost data and skills catalogue (added after review)
- `person_costs` — person_id, daily_cost_usd (derived from a fake salary band by seniority and location), valid_from / valid_to. **Leadership-only** access; used for margin and bench cost.
- `deal_location_split` — deal_id, location_id, pct (revenue attribution is set per deal).
- `work_schedules` — person_id, contract_pct, working_days, hours_start/end, flex_hours, valid_from / valid_to
- `client_sites` — id, client_id, city, country, tz, lat, lon
- `travel_legs` — person_id, assignment_id, from_site, to_site, depart, arrive (generated, estimated from distance)
- `alert_rules`, `alerts`, `alert_actions`, `alert_subscriptions`, `outbox` — see `05_alerts.md`
- `staffing_requests` — id, deal_id, requested_by, roles needed, allocation_pct, period, status (open / accepted / refused), decided_by.
- `llm_skills` — id, name, description, instructions, allowed_tools, allowed_roles, owner, version, status (draft / published).
- `users` / roles live in the auth layer (Clerk), mirrored by id.
- Still absent: performance evaluations and any personal identifier beyond fake name / email.

## 5. Domain logic (service layer)

### 5.1 Availability
`available_days(person, period)` = working days in the person's location (public holidays included via a small holiday table per country) − absences. `allocated_days` = sum over assignments × allocation %. Staffing rate = allocated ÷ available.

### 5.2 Match score (rules-based, explainable)
`score = Σ weight_i × component_i` (0–100), default weights to be agreed:

| Component | How |
|---|---|
| Skill coverage | Required skill present and level ≥ min_level (partial credit below) |
| Seniority fit | Exact = full, one level off = partial, two or more = low |
| Sector experience | Overlap between person sectors and client sector |
| Time-zone overlap | Overlapping working hours between person's location and delivery tz (via the IANA zones) |
| Availability (for candidates) | Free allocation over the role's period |

The result stores **per-component breakdown** so the UI and (later) the LLM can say *why*. Used two ways: grade existing assignments, and rank candidates for an open role.

### 5.3 KPIs
Staffing rate, bench, revenue recognised per month (daily rate × delivered days), revenue by location / client / sector, weighted pipeline, unfilled roles, upcoming roll-offs. Implemented as SQL views or functions with tests; each KPI can return its underlying rows.

### 5.4 Contract-end prediction
- **V0:** planned end date + extension probability from simple, visible rules (client history, deal size, sector, remaining unfilled pipeline for the same client). Output: expected roll-off date and expected bench per week for the next 13 weeks.
- **Later (optional):** a small statistical model once there is enough synthetic or real history. Only if it beats the rules on the fake data, otherwise we keep rules.

## 6. Fake data generation

- A script with a **fixed seed** creates all tables → same demo every time.
- Full specification (volumes, travel, schedules, skills, scenarios): `04_fake_data_spec.md`.
- Locations (validated): Paris `Europe/Paris`, London `Europe/London`, New York `America/New_York`, San Francisco `America/Los_Angeles`, Singapore `Asia/Singapore`.
- Realistic distributions (seniority pyramid, skill clusters, sector concentration) and **planted scenarios**: a great match, a bad match, a person over-allocated, a cluster of roll-offs in one month, a location with low staffing, a pipeline deal that would be a perfect fit for people about to roll off.
- All client and person names invented; a check ensures no name collides with a well-known real company.
- Output formats: the database file plus CSV exports (for slides and tests).

## 7. Time-zone handling

- Dates for staffing (start / end) are **calendar days, local to the delivery location**; timestamps (audit, ingestion) are UTC.
- Working-hours overlap computed with an IANA-aware library (no hand-written offsets), including daylight-saving changes.
- UI shows the viewer's zone and, on each assignment, the client's zone.

## 8. Security and data handling

- Synthetic data only, including the dummy salary / cost data; a banner in the UI and README states it.
- If real people or client data is ever introduced: salary and cost information in particular is a restricted category and needs explicit approval first — not part of this plan.
- Secrets (LLM keys, auth keys) only in environment variables, never in code or in the data files.
- Role-based access from V2; write tools only for roles that need them; full audit trail from V3.
- The project folder is excluded from the parent git repo (local `.git/info/exclude`); no `git init` for now.

## 9. Code standards (decided: readable by a human, not vibe-coded)

1. **Small, single-purpose files**: aim for under 200 lines, never a "god file". One entity or one feature per file.
2. **Business logic is pure and isolated** in `domain/`: no database, network or UI imports. UI and API only call it. This is what makes numbers testable and explainable.
3. **Names come from the business**: `computeStaffingRate`, `scoreMatch`, `forecastRollOffs` — not `calc1` or `utils`. No abbreviations beyond the documented ones.
4. **Strict typing**: TypeScript in strict mode, no `any`; inputs validated at the edges (zod, as in em-AI).
5. **Tests with small, hand-checkable fixtures** for every KPI and for the match score, plus one "reconciliation" test (dashboard totals equal the sum of their rows).
6. **Comments say why**, not what: each KPI function names the definition it implements (doc and section).
7. **Seed generator is readable**: one file per entity, all volumes and probabilities in a single config file, no magic numbers inside the code.
8. **One formatter and one linter** (Prettier, ESLint) enforced; no dead code, no copy-paste (shared components instead).
9. **Database**: `db/schema.sql` is the source of truth; SQL lives only in `src/db/` and `src/seed/`, never in UI code.
10. **Few dependencies**, each checked against the approved open-source licence list before being added.
11. **Review gate**: we build in small steps; each step is shown and agreed with you before the next; generated code is read, simplified and explained before it is kept.
12. **A short README per top-level folder** explaining what it contains and how to run it.

## 10. Repository layout (as built)

```
staffing2027/
  README.md                     index, status, decisions
  01 ... 06_*.md                specifications
  app/                          the web app (see app/README.md)
    src/domain/                 pure business logic, no I/O: capacity, staffing, revenue, match, forecast, alerts, targets (+ tests)
    src/db/                     schema.sql, SQLite client, repository (read), store (all writes + audit log)
    src/seed/                   fake data generator (`npm run seed`)
    src/services/               view models for pages, rights, email, ingest, plans
    src/llm/                    Mistral adapter, tools, assistant loop, built-in skills
    src/components/, src/app/   UI and routes (pages are thin)
```

Not created (not needed yet): `deck/` (PowerPoint, fed by these docs), `07_user_flows.md`.

## 11. Delivery plan and build status

| Step | Output | Status |
|---|---|---|
| 0 | Functional, technical, data, alert and dashboard docs | done |
| 2 | Schema + seed generator + domain functions with tests | done (19 tests) |
| 3 | V0 dashboards (Leadership, Staffing manager, Account lead), alerts, deals, people | done |
| 4 | V1 inbox (emails / transcripts), V2 assistant + skills, V3 propose -> confirm -> apply | built; the assistant and the text reading need `MISTRAL_API_KEY` and were **only tested with a stub model** |
| 5 | Assistant as home page (briefing + chat with links), Slack outputs (draft / simulated / webhook), meeting transcripts and deal changes in the Inbox, requests by named person or replacement | built; 28 tests; Mistral, Slack and Resend paths **not tested with real keys** |
| 5b | Planning view (zoom, filters, time zones, colours) and Connectors page (catalogue and status) | built; 37 tests |
| 6 | Connectors to existing tools: sales CRM / ERP (deal sync), Zoom / Teams, Notion, real Slack bot | **not built**, shown as targets on the deck (decision 25) |
| 7 | MCP server (tools exposed to other tools) and real meeting-tool connector | **not built**, discussed only |
| 8 | 12-month forecast page (demand series, model interface, baseline, backtest, hiring needs); Timestral adapter written but **off** until the license is approved | built; 67 tests |
| 8b | Run cost page (token estimates per action, calculator with typed prices) and the model-per-job table in the deck | built; 73 tests |
| 1 | User flows per role | not written yet |

### Differences between the spec and the build

| Spec | Build | Why |
|---|---|---|
| ORM (Drizzle or Prisma) | `better-sqlite3` with plain SQL | Fewer layers, easier to read; Postgres can come later |
| `forecasts` table | Computed on the fly (`domain/forecast.ts`) | Always consistent with the data, nothing to refresh |
| Revenue = straight line over the deal | Revenue = days delivered x the role's daily rate (`deal_roles.daily_rate`) | An unfilled role earns nothing, which makes staffing gaps visible in revenue |
| Alert thresholds in code | Editable by Leadership (`alert_rules` table) | Needed for the "rules and thresholds" tab |
| Auth with Clerk | Demo persona switcher (cookie `ce_user`) | Clerk comes with a real deployment; the code only uses `getViewer()` |

## 12. Technical decisions

| # | Decision | Status |
|---|---|---|
| D1 | App stack | **Validated:** new Next.js app reusing em-AI front-end stack, separate folder |
| D2 | Database | **Validated:** SQLite for V0 (local single file); built with plain SQL, Postgres later |
| D3 | Contracts & pipeline | **Validated:** one `deals` table with a status |
| D4 | Match score | **Validated:** rules-based, weighted, visible breakdown (no ML in V0) |
| D5 | Prediction in V0 | **Built:** simple explicit rules (`domain/forecast.ts`) |
| D6 | LLM design | **Validated:** skills (user-creatable) over tools, rights from the user's role, propose → confirm → apply; **provider: Mistral** |
| D7 | Auth | Demo persona switcher for now; Clerk (as em-AI) for a real deployment |
| D8 | Version control | **Decided for now:** no git init |
| D9 | Deployment | Local for V0; Railway later if shared (as em-AI) — to confirm |
| D10 | Language | Everything in English (UI, data, docs) — validated |
| D11 | Code quality | Standards of section 9 — validated |

## 13. Risks

- **KPI definitions drift** (staffing rate, revenue attribution) → freeze them in doc 01 before coding.
- **Fake data too clean** → planted scenarios and noise in the generator.
- **LLM invents numbers** → tool-only numbers, tested prompts.
- **Scope creep from V1–V3 into V0** → each version has a demo gate.
