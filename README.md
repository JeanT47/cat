# Cat's-Eye (Staffing 2027)

A staffing tool for Forward Deployed Engineers across locations, time zones and clients.
**Status: first full version built** (V0 dashboards, alerts, requests, emails, assistant, skills, inbox). All data is synthetic.
To run it: see `app/README.md`.

## Documents

| File | Content |
|---|---|
| `01_functional_objective.md` | Goal, users, scope V0 → V3, KPI definitions |
| `02_technical_architecture.md` | Stack, data model, domain logic, code standards, technical decisions |
| `03_roles_and_leadership.md` | The three roles, rights matrix, staffing request flow, leadership numbers |
| `04_fake_data_spec.md` | Fake data: volumes, locations, travel, schedules, skills, scenarios |
| `05_alerts.md` | Alert catalogue, Alerts page, automation |
| `06_dashboards.md` | Dashboards per persona, targets |
| `app/README.md` | How to run the app, structure, what needs keys |
| `07_user_flows.md` | *(not written yet)* |
| `08_api_and_code_reference.md` | Pages, HTTP API, code map, alert rules, known limitations |
| `deck/` | PowerPoint slides (architecture and flows) |
| `10_llm_use_map.md` | Where a language model or a forecasting model (Timestral) can help; guardrails |
| `12_performance.md` | Performance review: what was slow, what was changed, how to run it fast, what is left |
| `13_actions_and_connectors.md` | The AI acts, a person approves: proposed actions, connectors (simulated, MCP), what is left |
| `14_skills_lifecycle.md` | Skills: draft, review, active, retired; personal or shared; who approves; screening; switch-off |
| `15_shared_proposals.md` | Staffing proposals from the chat: apply after a confirmation, or share and validate together |
| `16_matching_cards.md` | Matching cards: Go / No go on one candidate at a time, kept as memory |
| `11_alerts_llm_and_user.md` | Design of user-defined and model-assisted alerts for production (to decide) |
| `09_product_readme.md` | Product README for shipping: install, configure, what is safe, production checklist |
| `TODO.md` | What is left to do, to validate or to verify |

## Decisions (master list)

| # | Decision |
|---|---|
| 1 | Name **Cat's-Eye**, orange brand colour |
| 2 | New Next.js app reusing the em-AI front-end stack, in its own folder |
| 3 | SQLite (local file) for V0, Postgres from V1 |
| 4 | Contracts and pipeline in one `deals` table with a status |
| 5 | Match score: rules-based, weighted, explainable |
| 6 | Three roles: Account lead, Staffing manager, Leadership; also the LLM personas |
| 7 | LLM: **Mistral**, behind a thin adapter; user-creatable **skills** with rights from the caller's role |
| 8 | Dummy cost / salary data included (Leadership-only) for margin numbers |
| 9 | Revenue per location is set per deal |
| 10 | One Staffing manager per location; cross-location needs are requests |
| 11 | Staffing manager does not see deal values; Account lead and Staffing manager see only their own people plus available ones |
| 12 | Volumes: 400 people (Paris 104, London 83, New York 97, San Francisco 63, Singapore 53), 300 deals, 50 pipeline |
| 13 | Clients worldwide, real company names (internal use); unprofitable and lost deals use fictional companies; no dispute stories; no real people |
| 14 | Dashboards: Leadership (Staffing + Revenue tabs), Staffing manager (Opportunities & forecast), Account lead (My clients + chat) |
| 15 | Default period = current quarter, filterable to any range |
| 16 | Target visibility: each Staffing manager sees only his own location's targets |
| 17 | Code must be clean and readable by a human (standards in doc 02, section 9) |
| 18 | No `git init` for now; everything in English |
| 19 | Build everything now, including the assistant (V2) and requests (V3); emails are drafts or simulated, real sends go only to the test inbox and need a confirmation each time |
| 20 | The assistant is the home page of every persona: it opens with the most important items (each with a link and an "Ask" button) and answers free questions with links to the pages |
| 21 | Outputs: when a deal is signed a Slack message is drafted for `#new-deals` (no money in it); when a person is staffed a direct message to that person is drafted. Drafts, simulated feed, then a real post to one channel through a webhook, after a confirmation. Direct messages are simulated only |
| 22 | Inputs: meeting transcripts are read like emails and become proposals in the Inbox (deal signed, lost or slipping, new dates, contract extension, absence, staffing request). Nothing changes until a person accepts |
| 23 | An account lead can request a profile, a named person, or a replacement for someone already on the deal. The staffing manager of that person's location decides |
| 24 | MCP (a server exposing the tools to other tools, a client for meeting tools) and real meeting-tool and Slack-bot integrations are discussed, not built. ACV rules limit which meetings may be recorded |
| 25 | Principle: Cat's-Eye connects to the tools people already use instead of asking for double entry. Inputs: sales CRM / ERP (deals pulled in one way, the sales tool stays the source of truth for deals), meeting tools (Zoom, Teams), Notion, email. Outputs: Slack, email, Notion. In the demo only pasted texts and seed data stand in; connectors are **targets, to validate** |
| 26 | Planning view for staffing managers (Leadership too): timeline per person, soonest start or end first, zoom, filters, group by team / client / seniority / time zone, colour codes. "Team" is built as the person's function |
| 27 | A Connectors page (Leadership) lists the tools to plug in with their status; a product README (`09_product_readme.md`) says how to ship and what to do before real data |
| 28 | Leadership alerts are aggregated business alerts (per location, per client, per skill); they never name a person and the drill-down stops at clients (new Clients page). Person-level alerts stay with staffing managers and account leads |
| 29 | Planning: skill and level filter, "who is available between two dates" (free % over the period), agenda of coming starts and ends, state in the address; the page lists only the rows on screen so 400 people stay fast |
| 30 | 12-month forecast page for Leadership (`/leadership/forecast`): weekly demand series, a model interface with a built-in baseline and a Timestral adapter that stays OFF until the license is approved; signed demand stays exact, the model only predicts what is not in the pipe; hiring needs by skill domain and location, always aggregated; a replay of the past says whether a model beats "repeat the last value" |
| 31 | Models by job (chat Large, Inbox Flash, small tasks Nano, search by meaning Embed, forecast Timestral off, transcription idea) and the token rationale are in the deck and in doc 10; a Run cost page (`/leadership/costs`, Leadership) estimates tokens per action and monthly cost from prices the user types (no price is stored). Embeddings (profiles, roles, missions) and one model setting per job are **built** (decision 32), waiting for a key |
| 32 | Search by meaning: table `embeddings`, `npm run embeddings` or the Connectors button, 15% of the match score, assistant tool `search_by_meaning`, "Similar missions" on the deal page, "Compare: rules only" for manual validation; settings `MISTRAL_MODEL_CHAT / _INGEST / _SMALL / _EMBED` |
| 33 | Performance review (doc 12): `npm run dev` uses Turbopack, the demand series and the date arithmetic are faster, a cache regression of the search by meaning is fixed; use `npm run prod` for demos |
| 34 | Alert follow-up (doc 05, section 3): the status of an alert is shared (new, seen, waiting for a reply, reply received, no reply, resolved, archived, plus snoozed and dismissed) with an owner; an alert can ask a question on Slack (simulated direct message, editable, no figures) and waits 3 days for the answer; the small model only suggests what to do with the answer, a person decides; alerts whose cause is gone are archived at once, resolved ones after 14 days |
| 35 | Landing page at `/` (retro arcade look, pixel cat, three "players" = the three roles, six "levels" = main features). It replaces the old redirect to `/home`; a START button signs in as the demo person of that role. The pixel cat in the hero follows the pointer with its pupils, winks every 7 s and blinks every 11 s; a click turns it into a golden cat with an M (a nod to Mistral's chat, our own drawing) and back (CSS and a few lines of script, still when the user asks for less motion). The logo is a pixel-art cat's eye. No data on the page except three demo names |
| 36 | The AI acts, a person approves (doc 13): an alert proposes actions (Slack question, CRM note, calendar event); each one runs through a connector tool only after a click, with the server re-checking the action, the role and the arguments; every decision is logged. Connectors share one shape (simulated or live, tools read or write); real tools plug in through `MCP_SERVERS` after the demo. Validated by Jean: Leadership validates rule changes, nothing runs without a click, steps 1 to 4 before the demo, learning after |
| 37 | Skills life cycle and moderation (doc 14): a skill is draft, waiting for review, active or retired; a personal skill needs no review and runs for its owner only; a shared skill is approved first (by Leadership if Leadership may run it, otherwise by a staffing manager or Leadership), nobody approves their own except Leadership, a rejection needs a reason, editing a shared skill sends it back to draft; warnings help the reviewer; the owner, a reviewer or Leadership can switch a skill off; each step is logged |
| 38 | Staffing proposals from the chat (doc 15): the assistant's staffing plan comes back as a card with Apply and Share for validation. Apply asks for a confirmation that shows what goes out (Slack to each person, email to the account lead), re-checks every line, then assigns and logs. Share asks chosen colleagues (managers, Leadership, the deal's account lead) who all must approve on a Validations page; one refusal needs a reason and stops it; only the creator applies. Cards are filtered by the viewer's rights |
| 39 | Matching cards (doc 16): a Tinder-like page where a manager answers Go or No go on one candidate for one open role at a time (swipe, arrow keys or buttons). A No go asks why and is only hidden for the session; every answer and reason is kept in `match_decisions` as the future memory for learning. Go answers become a draft plan and proposal (Apply or Share); a swipe never changes staffing. Cards show no cost, rate or deal value |

## Open questions

See the last section of each document: 01 (Q1–Q3), 02 (none blocking), 03, 04 (F1–F2), 05 (A1–A4), 06 (T1–T4).

## Working rules

- Specification first; building started once Jean said "go all in" (decision 19).
- Docs are kept up to date with every decision; this folder stays clean (no stale files, no duplicated decisions).
- The presentation (PowerPoint) is fed from these documents.
