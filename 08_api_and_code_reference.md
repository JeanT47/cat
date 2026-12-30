# 08 - API and code reference

How the app is built, where each thing lives, and every HTTP route. For running the app see `app/README.md`; for the business definitions (staffing rate, revenue, match score) see docs 01 and 02.
Paths are relative to `app/src/`. Every exported function has a short comment in the code; this document is the map, the code comments are the detail.

## 1. How a request flows

```
Browser page (React, src/app/...)            reads:  getViewer() -> services/* -> domain/* -> db/repository
   |  button click                           writes: fetch('/api/...') -> route.ts -> services/* -> db/store (+ audit log)
   v
API route (src/app/api/.../route.ts)         checks the caller's role, validates the body, calls one service function
```

Rules that hold everywhere:

- **Pages are thin.** They read the viewer, ask a `services/` function for a ready-made view, and display it.
- **`domain/` has no I/O.** It works on an in-memory `Index` built from the database (`db/repository.ts`, cached; `invalidateSnapshot()` after a write). This is what the unit tests cover.
- **All writes go through `db/store.ts`** and write an `audit_log` row. Reference data (people, deals, assignments) changes only through `applyAssignment` and `extendDeal`, after a human confirmed.
- **Rights are checked on the server** (`services/rights.ts`), never only in the UI.
- **The demo user** is the cookie `ce_user` (`lib/session.ts`, `getViewer()`); the persona switcher sets it through `POST /api/session`.

## 2. Pages

| URL | Who | What |
|---|---|---|
| `/` | all | Landing page (retro look): what Cat's-Eye is, and a START button per role that signs in as the demo person of that role, then opens `/home` |
| `/home` | all | **Cat's-Eye**: briefing of the most important items (each with "Open" and "Ask Cat's-Eye") and the chat. `?q=` pre-fills a question |
| `/leadership/staffing` | Leadership | Staffing rate vs target, breakdown by dimension with drill-down, filters, weekly chart |
| `/leadership/costs` | Leadership | Run cost: tokens per action (estimates), calculator with usage, model per action and prices typed by the user |
| `/leadership/forecast` | Leadership | 12-month demand forecast, hires to anticipate (company, skill domain, location), accuracy of the model replayed on the past |
| `/leadership/revenue` | Leadership | Revenue, margin, average rate vs target, gap split (volume / rate), "what is not working" |
| `/manager` | Staffing manager (Leadership with `?location=`) | Opportunities with best candidates, roll-offs, forecast, bench, weekly starts/ends |
| `/clients` | Account lead | Own clients and deals, contracts ending, available people, assistant chat |
| `/planning` | Staffing manager (own location), Leadership (all or one location) | Timeline per person or agenda of starts and ends: zoom, filters (person, client, team, skill and level, who is available between two dates, who starts or ends soon, free today); state kept in the address (`?q=&client=&skill=&level=&from=&to=&free=&focus=&group=&color=&mode=`), group by team / client / seniority / time zone, colours by status / client / time-zone overlap / remote vs on-site |
| `/leadership/clients` | Leadership | Clients with revenue (12 months), margin, open roles and next end; filter by location, sort; click a client to see its deals. The lowest level Leadership drills down to |
| `/connectors` | Leadership | Catalogue of tools to plug in: status, settings present or missing, how to connect; the tools alerts can use (read or write, who approves) |
| `/alerts` | all | Open alerts (filter by status), snoozed/dismissed, resolved and archived, rules and thresholds (edit: Leadership), history; ask on Slack, record the answer, resolve |
| `/deals`, `/deals/[id]` | all (account lead: own deals) | Deal list by status; detail with roles, people, candidates, request form |
| `/people`, `/people/[id]` | all (filtered by rights) | People list and profile (cost shown to Leadership only) |
| `/plans/[id]` | Staffing manager, Leadership | A staffing plan: proposed person per open role, "Apply" per line |
| `/requests` | all | Staffing requests between locations; accept/refuse for the asked location |
| `/outbox`, `/outbox/new`, `/outbox/[id]` | all | Email drafts; simulate sending or send a test to the test inbox |
| `/assistant` | all | Redirects to `/home` (keeps `?q=`) |
| `/slack` | all (post: Staffing manager, Leadership) | Slack drafts and the simulated feed, filter by channel |
| `/validations`, `/validations/[id]` | all | Staffing proposals made by or shared with the viewer: cards with Apply, Share, Approve, Refuse, Comment (doc 15) |
| `/matching`, `/matching/[dealId]` | staffing manager, Leadership | Deals to staff, then Go / No go cards for each open role (doc 16) |
| `/skills` | all | Review queue, skills you can run, your skills (edit, submit, switch off, history), create form (doc 14) |
| `/ingest` | all | Inbox: paste an email or a meeting transcript (managers, Leadership; a sample meeting is one click away), accept/reject proposed changes |

## 3. HTTP API

All routes are `POST`, JSON in, JSON out. Errors return `{ "error": "..." }` with status 400 (bad input), 403 (not allowed) or 503 (assistant not configured). The caller is identified by the `ce_user` cookie.

| Route | Who | Body | Does | Returns |
|---|---|---|---|---|
| `/api/embeddings/sync` | Leadership | none | Updates the search-by-meaning index (only new or changed texts go to the model) | `{ embedded, unchanged, removed, tokens, status }` |
| `/api/session` | anyone (demo) | `{ userId }` | Sets the `ce_user` cookie | `{ home }` |
| `/api/alerts/state` | anyone who can see the alert | `{ key, action: seen \| snooze \| dismiss \| resolve \| reopen, note? }` | Changes the **shared** status; the user becomes the owner; snooze = 7 days; 400 if the alert is not visible to them | `{ ok }` |
| `/api/alerts/action` | anyone who can see the alert, role allowed on the tool | `{ key, proposalId, decision: approve \| reject, edit? }` | Approves or rejects one action the alert proposes (Slack question, CRM note, calendar event). The server looks the action up again from the alert; `edit` replaces the one editable field. Logged in `action_log` | `{ ok, message }` or 400 with the reason |
| `/api/alerts/reply` | anyone who can see the alert | `{ askId, text }` | Stores the answer received to a question; the small model may suggest what to do | `{ ok, proposal? }` |
| `/api/alerts/rules` | Leadership | `{ id, enabled, params }` | Saves thresholds of one rule (unknown params ignored); alerts recompute | `{ ok }` |
| `/api/plans` | Staffing manager, Leadership | `{ dealId }` | Creates a draft plan: best free person per open role, from the caller's own pool | `{ id }` |
| `/api/plans/[id]/apply` | Staffing manager, Leadership | `{ roleId, personId }` | Applies **one** line: creates the assignment. Only for signed deals, empty roles, and (staffing manager) people of his own location | `{ ok }` |
| `/api/requests` | all (the deal, if any, must be visible to the caller) | `{ dealId?, locationId?, description?, skillId?, seniority?, personId?, replacesPersonId?, allocationPct, start, end }` | Creates an open request. With `personId` the location is that person's (who must be visible to the caller); `replacesPersonId` must be on the deal. Description is generated if empty | the request |
| `/api/slack/[id]/post` | Staffing manager, Leadership; drafts only | `{ mode: simulate }` or `{ mode: real, confirmed: true }` | `simulate` adds it to the feed. `real` posts to the webhook channel (needs `SLACK_WEBHOOK_URL`, channels only, never DMs) | `{ ok }` |
| `/api/requests/[id]` | Staffing manager of that location, Leadership | `{ status: accepted \| refused, note? }` | Decides a request that is still open | `{ ok }` |
| `/api/outbox` | all | `{ to, subject, body }` | Saves a draft | `{ id }` |
| `/api/outbox/[id]/send` | Author of the message, Leadership; drafts only | `{ mode: simulate }` or `{ mode: test, confirmed: true }` | `simulate` marks it sent inside the app. `test` really sends to `TEST_EMAIL_TO` and is refused without `confirmed: true` | `{ ok }` |
| `/api/chat` | all | `{ messages: [{role, content}], skillId? }` | One assistant turn (needs `MISTRAL_API_KEY`) | `{ text, trace: [{tool, arguments}] }` |
| `/api/skills` | all | `{ action: 'save', id?, name, description, instructions, allowedTools[], allowedRoles[], scope }` or `{ action: 'submit' \| 'approve' \| 'reject' \| 'retire', id, note? }` | Saves a draft or makes one step of the life cycle (doc 14); rules in `domain/skills.ts`; errors come back as 400 with the reason | the skill |
| `/api/proposals` | all | `{ action: 'share', id, reviewers[], note? }`, `{ action: 'approve' \| 'reject', id, comment? }`, `{ action: 'comment', id, text }`, `{ action: 'cancel', id }`, `{ action: 'apply', id, sendInfo }` | One step on a staffing proposal (doc 15); rules in `domain/proposals.ts`; errors come back as 400 with the reason | the updated card (and the result of an apply) |
| `/api/matching` | staffing manager, Leadership | `{ action: 'answer', dealId, roleId, personId, decision, reason? }` or `{ action: 'plan', dealId, picks[] }` | Keeps one Go / No go answer, or turns the Go answers into a draft plan and proposal (doc 16) | `{ ok }` or `{ card }` |
| `/api/ingest` | managers, Leadership (`extract`); all (`accept`, `reject`) | `{ action: extract, kind, text }` or `{ action: accept \| reject, id }` | `extract`: model reads the text (email or meeting) and saves **proposals** only: `deal_update` (status, probability, dates), `contract_extension`, `absence`, `staffing_request`. `accept` applies one proposal; all types except `staffing_request` are for managers/Leadership. A deal moved to *signed* drafts the `#new-deals` Slack message | `{ found }` or `{ ok }` |

## 4. Code map

### `domain/` - business logic (pure, tested)

| File | Key functions |
|---|---|
| `types.ts` | Person, Deal, DealRole, Assignment, Snapshot, Period... |
| `index.ts` | `buildIndex(snapshot)`: lookup tables used everywhere |
| `dates.ts`, `holidays.ts` | Calendar helpers; weekdays only; fixed public holidays per location |
| `capacity.ts` | `availableDays`, `allocatedDays`, `allocationOnDay`: available = weekdays minus holidays and absences, times contract % |
| `staffing.ts` | `staffingFigures` (people view), `staffingBy` (per group), `fillFigures` (roles filled), `weeklyStaffing` |
| `revenue.ts` | `dealRevenue` (days delivered x role daily rate), `dealCost`, `revenueFigures`, `varianceSplit` (volume vs rate effect) |
| `match.ts` | `scoreMatch` (skill 40, seniority 20, sector 15, location 15, availability 10, with notes), `rankCandidates` |
| `availability.ts` | `freeCapacity` (free % over a period, absences), `isAvailable`, `freeFrom` |
| `planning.ts` | `classifyMission` (starting soon, ending soon, running, later, past), `assignLanes` (stack overlapping missions) |
| `semantic.ts` | `cosine`, `percentileRank`, `profileText`, `roleText`, `dealText` (the texts sent to the embedding model: no name, email, cost or value) |
| `run-cost.ts` | `ACTIONS` (tokens per action, proposed model), `monthlyVolumes`, `monthlyTokens`, `monthlyCost`; no price inside |
| `demand-history.ts` | `weeklyDemand`, `weeklyPipelineDemand` (FTE per week, total / skill domain / location), `currentCapacityFte` |
| `forecast-model.ts` | `ForecastModel` interface, `baselineModel`, `lastValueModel`, `seasonalProfile`, `backtest` |
| `forecast.ts` | `extensionProbability` (rules, with reasons), `rollOffs` |
| `timezone.ts` | `overlapHours`, `estimatedTravelHours` |
| `targets.ts` | `targetValue`, `staffingTarget`, `targetStatus` (on-track / at-risk within 5 pts / off-track) |
| `alerts/` | `RULES` (catalogue, section 5), `computeAlerts`, `visibleTo`; one function per rule in `staffing-rules.ts` and `business-rules.ts`; `workflow.ts` (stages, delays), `playbook.ts` (the actions an alert proposes) |
| `integrations/` | Connectors: `types.ts` (shape), `slack.ts`, `email.ts`, `crm.ts`, `calendar.ts` (simulated), `mcp.ts` (real tools from `MCP_SERVERS`), `registry.ts` |

### `db/` - storage

| File | Role |
|---|---|
| `schema.sql` | All tables (reference data + app state). Rebuilt by `npm run seed` |
| `client.ts` | Opens the SQLite file (`STAFFING_DB` or `data/cats-eye.db`) |
| `repository.ts` | `getIndex()` loads and caches the snapshot; `invalidateSnapshot()` after writes |
| `store.ts` | Every write: rule settings, alert states, requests, outbox, Slack messages, skills, plans, `applyAssignment`, `extendDeal`, `updateDeal`, `addAbsence`, proposed changes, `audit`, `listAudit` |

Tables: reference data `locations, skills, sectors, people, clients, deals, deal_roles, assignments, absences, travel_legs, targets, users, meta`; app state `staffing_requests, alert_states, alert_rules, outbox, slack_messages, llm_skills, skill_reviews, proposals, proposal_reviews, proposal_comments, match_decisions, proposed_changes, staffing_plans, audit_log`.

### `services/` - what pages and tools need

| File | Role |
|---|---|
| `rights.ts` | `visibleDeals`, `visiblePeople`, `canSeeCost`, `canSeeDealValue`, `isAvailable`: the single source of "who sees what" |
| `period.ts`, `dimensions.ts` | Period from the URL (default: current quarter); dimensions and filters (`f_<dim>` params) for breakdown and drill-down |
| `staffing-view.ts`, `revenue-view.ts` | View models of the two Leadership tabs |
| `manager-view.ts`, `clients-view.ts` | View models of the Staffing manager and Account lead homes |
| `links.ts` | `makeLinker(viewer)`: links to a person, deal or client only when the viewer may open that page (used through `NameLink` in `components/ui.tsx`) |
| `embeddings.ts` | `syncEmbeddings`, `embeddingStatus`, `closenessFor` (profile vs role), `similarDeals`, `searchByMeaning`; vectors cached in memory with a stamp |
| `demand-forecast.ts` | `buildDemandForecast`, `getDemandForecast` (cached per snapshot), `targetUtilisation`, `reliabilityOf` |
| `timestral.ts` | Timestral adapter, off unless `TIMESTRAL_URL` is set (needs license approval first); `activeForecastModel` |
| `leadership-clients.ts` | `buildLeadershipClients`: one row per client with its deals, no person |
| `planning-view.ts` | `buildPlanning`, `slimPlanning` / `expandPlanning` (light data for the browser): one row per person with missions and absences on lanes, next start or end, time zones; no cost, no deal value |
| `connectors.ts` | `listConnectors`: the catalogue and the status of each tool (reads settings, never shows values) |
| `alerts.ts` | `alertsFor(viewer, view)`: computed alerts (cached) + open requests + their shared follow-up (case, latest question); archives alerts whose cause is gone; views open / hidden / closed |
| `alert-actions.ts` | `changeStatus`, `proposalsFor`, `decideAction` (approve or reject, runs the connector tool, logs), `recordReply`, `proposeOutcome` (small model, optional) |
| `plans.ts` | `createPlan`, `applyPlanLine` |
| `email.ts` | `draftForDeal`, `simulateSend`, `sendTest`, `realSendConfigured` |
| `ingest.ts` | `extractChanges`, `describeChange`, `changesFor`, `acceptChange`, `rejectChange` (emails and meeting transcripts) |
| `ingest-samples.ts` | `sampleTranscript`: demo weekly meeting built from real deal and person names |
| `briefing.ts` | `buildBriefing(viewer)`: the most important items for the home page (max 7, no model needed) |
| `slack.ts` | `draftDealSigned`, `draftStaffedNotice`, `simulatePost`, `postForReal`, `slackRealConfigured` |
| `assistant-page.ts` | Skills the viewer may run and example questions per role |
| `matching.ts` | Matching cards: deck of a deal, answers, plan from the Go answers (doc 16) |
| `proposals.ts` | Staffing proposals: card, share, validate together, apply with the information that goes out (doc 15) |
| `skills.ts` | Skill life cycle: save draft, submit, review, retire, cards for the Skills page (doc 14) |

### `llm/` - assistant

| File | Role |
|---|---|
| `mistral.ts` | `ChatModel` interface and the Mistral implementation (swap provider by writing one file like it) |
| `tools.ts` | The tools (incl. `search`, `get_deal`, `get_person`, `get_briefing`; `prepare_staffing_plan` and `draft_email` for managers); `toolsFor(role)`, `runTool`. Each tool checks rights and returns a page `link`; none changes staffing; `create_staffing_request` only saves a proposal |
| `assistant.ts` | `ask`: builds instructions (role persona + skill), runs tool calls (max 5 rounds) with the caller's rights |
| `default-skills.ts` | The built-in skills, written to the database by the seed |

### `seed/` - fake data

`npm run seed` rebuilds the database. Same seed, same data. Planted scenarios (over-allocation, bad match, roll-off cluster, skill shortage, weak location) are in `scenarios.ts`; volumes and mixes in `config.ts`; see doc 04.

## 5. Alert rules

| Rule | Raises an alert when | Parameters (default) | Seen by |
|---|---|---|---|
| `rolloff` | A deal ends soon and its people have nothing next | days 30, critical days 14 | Staffing manager |
| `long-bench` | People without assignment for several weeks (one alert per location) | weeks 4 | Staffing manager |
| `over-allocation` | Someone is above 100% in a coming week | days 60 | Staffing manager |
| `unfilled-role` | A signed deal has roles nobody covers (**one alert per deal**, critical if started and under 50% covered) | days 30 | Staffing manager, Account lead |
| `weak-match` | A running assignment has a low match score | min 45, critical 33 | Staffing manager, Account lead |
| `skill-gap` | Demand for a skill exceeds free supply | days 90, min level 3 | Staffing manager, Leadership |
| `tz-overlap` | A remote assignment has few shared hours with the client | min hours 3 | Staffing manager |
| `leave-collision` | Planned leave overlaps an assignment | days 30, min absence days 3 | Staffing manager |
| `contract-ending` | One of your deals ends with no follow-up | days 60 | Account lead |
| `staffing-vs-target` | A location is below its staffing target | 5 pts, critical 12 pts | Leadership |
| `revenue-at-risk` | Expected revenue loss from contracts that may not extend | $1.5M | Leadership |
| `pipeline-coverage` | Weighted pipeline covers too little of the free capacity | 40%, 90 days | Leadership |
| `low-margin` | A deal in progress has a thin margin (links to the client) | 15% | Leadership |
| `client-concentration` | One client is a large share of revenue (links to the client) | 10% | Leadership |
| `open-roles-impact` | Per location: open roles on signed deals and the revenue they delay; evidence lists clients | 30 days, $100k, critical $400k | Leadership |
| `bench-cost` | Per location: cost of the days nobody is booked this quarter | $600k, critical $1.2M | Leadership |
| `revenue-forecast` | Per location and company: booked revenue this quarter is below the revenue target | 5%, critical 15% | Leadership |
| `low-margin` | A deal in progress has a thin margin | 15% | Leadership |
| `client-concentration` | One client is a large share of revenue | 10% | Leadership |
| `request-waiting` | A staffing request is still open (built from requests, not a rule) | none | Staffing manager, Leadership |

The audience of each alert comes from this catalogue only (`domain/alerts/rules.ts`). **Leadership sees aggregated business alerts and goes down to clients, never to a single person**: its alerts name no person and link to `/leadership/clients`, `/leadership/staffing` or `/leadership/revenue` (`leadershipLink`). The status of an alert (seen, waiting for a reply, snoozed, dismissed, resolved, archived) is **shared** by everybody who sees it (`alert_cases`, `alert_asks`); see doc 05, section 3.

## 6. Environment variables

| Variable | Used by | Effect when missing |
|---|---|---|
| `MISTRAL_API_KEY`, `MISTRAL_MODEL` | `llm/mistral.ts` | Assistant and text reading answer "not configured" |
| `RESEND_API_KEY`, `EMAIL_FROM`, `TEST_EMAIL_TO` | `services/email.ts` | "Send test" is disabled; drafts and simulation still work |
| `SLACK_WEBHOOK_URL` | `services/slack.ts` | "Post for real" is disabled; drafts and the simulated feed still work |
| `FROM_EMAIL` | `services/email.ts` | Used when `EMAIL_FROM` is not set |
| `STAFFING_DB` | `db/client.ts` | Uses `app/data/cats-eye.db` |

## 7. Known limitations (read before trusting a number)

Found while documenting the code. None blocks the demo; all are candidates for the next iteration.

| Area | Limitation |
|---|---|
| Sign-in | The `ce_user` cookie is a plain user id, not signed: anyone can impersonate anyone. Demo only; replaced by real auth (Clerk) before any shared deployment |
| Leadership views | `buildStaffingView` and `buildRevenueView` take no viewer: the Leadership-only rule is enforced by the page that calls them |
| Calendars | Working days for deal coverage and leave collisions use the Paris holiday calendar for everybody; holidays are fixed dates only (no Easter-based days) |
| Over-allocation | Only Mondays are sampled, so an over-allocation inside a single week can be missed; one alert per person (first bad week) |
| Roll-off | "Nothing next" only looks at assignments starting after the deal ends; a person already on another assignment across that date still counts as free |
| Pipeline coverage | Free capacity ignores absences, holidays and contract % |
| Audit | `saveProposedChange` (so the assistant's `create_staffing_request`) writes no audit entry; the human decision that follows does |
| Alert follow-up | Answers to Slack questions are typed in by a person; nothing reads Slack yet. Tables added after the first release are created when the database opens but never altered: a change of columns needs `npm run seed` |
| Dead code | `monthlyRevenue` (domain), `dealDays` (manager view), `planPeriodEnd` (plans) are not used |
| Seed | `createDatabase` deletes the existing database file (that is its job); never call it on a database you want to keep |
