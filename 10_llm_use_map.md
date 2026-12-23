# 10 - Where a language model (or a forecasting model) can help

Status: **MAP for discussion, 2026-12-23.** Only the first block is built. Nothing below it is decided.

How to read it: *Value* = what the user gains. *Risk* = what can go wrong. *Type* = LLM (language model), rules (plain code, no model), TS (a time-series model such as Timestral). The rule of the product stays the same everywhere: **a model proposes, a person confirms, nothing changes by itself, and rights are checked by code, not by the model.**

## 1. Built today

| Where | What the model does | Status |
|---|---|---|
| Home page chat | Answers questions with role-filtered tools; writes links to pages | Built, tested with a stub model only |
| Skills | A saved instruction plus the tools it may use (can only narrow rights) | Built |
| Inbox: emails and meetings | Reads a text and proposes changes (deal signed, lost, slipping, extension, leave, request) | Built, stub-tested |
| Draft email, prepare staffing plan | Prepares a draft or a plan for a person to confirm | Built |
| Alerts: answer to a Slack question | Small model reads the answer and suggests resolve, keep open or ask again; the person decides | Built, stub-tested, no key |

Not model-based today (on purpose): alerts, daily briefing, match score, availability, forecasts. They are rules, so they are cheap, repeatable and explainable.

## 2. Map of opportunities

### 2.1 Inputs (turn text into data)

| Idea | Type | Value | Risk | Priority |
|---|---|---|---|---|
| Deal description or RFP text -> draft roles (skills, seniority, FTE, dates) | LLM | High: nobody types roles twice | Wrong skills; a person reviews | High |
| Match a CRM deal or client name to ours (entity resolution) | LLM + rules | Medium: needed for the CRM sync | Wrong link; show confidence | High |
| Meeting notes from Zoom, Teams, Notion into proposals | LLM | High | Recording rules; prompt injection | Built for pasted text |
| Slack or Teams messages about availability, leave, preferences | LLM | Medium | Privacy; noise | Later |
| Constraints in text ("client wants a French speaker, no travel") -> match filters | LLM | Medium | Over-filtering | Medium |
| CV or profile text -> skills and levels | LLM | Medium | Personal data: needs your data classification rules first | Later, needs approval |

### 2.2 Search and navigation

| Idea | Type | Value | Risk | Priority |
|---|---|---|---|---|
| **Ask in words, get a filtered planning**: "senior Python free in Singapore in March" becomes the planning address (skill, level, dates) | LLM -> URL | High, low risk: the model only fills filters | None beyond a wrong filter, which is visible | **High, quick** |
| Same for deals, people, clients, alerts | LLM -> URL | Medium | Same | Medium |
| Explain a number ("why is Singapore at 66%?") using the same data as the page | LLM + tools | High | Wrong explanation; show the figures used | High |

### 2.3 Staffing decisions

| Idea | Type | Value | Risk | Priority |
|---|---|---|---|---|
| Staffing plan across several deals with conflicts, alternatives and a plain explanation | LLM + rules | High | Plan must come from the rules; the model explains and orders | Medium |
| Suggest a replacement when someone leaves a deal, with the impact on other deals | rules + LLM text | Medium | Wrong impact | Medium |
| Negotiation between locations: draft the request, the answer, the trade-off | LLM | Medium | Tone; a person sends | Later (agent) |

### 2.4 Alerts (see doc 11)

| Idea | Type | Priority |
|---|---|---|
| Alerts written by the user in plain words, run as rules | LLM to write, rules to run | High |
| Alerts found in text (client unhappy, scope grows, person wants to leave) with the quote as evidence | LLM | Medium |
| Group, rank and explain alerts for each user; weekly digest | LLM | Medium |

### 2.5 Outputs

| Idea | Type | Value | Risk | Priority |
|---|---|---|---|---|
| Slack and email drafts in a good tone, per audience (client, team, staffed person) | LLM | Medium | Leaking numbers; keep the rule "no money in Slack" in code | Medium |
| Weekly digest per role (what changed, what needs you) | LLM over rules output | High | Wrong summary; link every line to a page | High |
| Meeting prep for the pipeline meeting and minutes afterwards | LLM | Medium | Recording rules | Medium |
| Commentary on a variance ("revenue is $1M under target because...") | LLM + tools | Medium | Wrong cause | Medium |

### 2.6 Data and operations

| Idea | Type | Value | Priority |
|---|---|---|---|
| Data quality: spot odd assignments, duplicates, overlapping contracts, with an explanation | rules, LLM for the explanation | Medium | Medium |
| Skills catalogue upkeep: merge duplicates, suggest levels from deals done | LLM | Medium | Later |
| Test data and demo scenarios generated on request | LLM | Low | Later |
| Help and onboarding questions over the docs | LLM + search | Low | Later |

### 2.7 Agents (the future)

Agents are loops that run on a schedule, look at the data, and **propose** (plans, drafts, requests, alerts) with an approval level per action. Examples: a Monday agent that prepares the staffing plan for the week; an agent that watches the pipeline and tells each location what is coming. They need the pieces above first: reliable tools, an audit log, approval levels, evaluation sets. An MCP server would let other tools call the same tools with the same rights.

## 3. Forecasting: is Timestral useful?

**What it is.** Timestral is Mistral's family of time-series models (announced 15 October 2026): four sizes from 5M to 209M parameters, zero-shot (no training on your data), forecasts with uncertainty bands (21 quantiles), accepts extra known-future inputs, runs on a CPU. The benchmark claims are Mistral's own; I found no independent check.

**Where it could help in Cat's-Eye.** Most of the staffing future is already known from contracts (who ends when), so a forecast adds nothing there. It helps for the part that is *not* known:
- weekly new demand per skill and per location (requests, deals signed), beyond the weighted pipeline we already use;
- weekly bench and staffing rate per location, with a band instead of a single number;
- revenue and signed value per quarter, with a band, for the revenue forecast alert;
- absences and leave volume around holidays.

**What it needs.** Real history: at least two or three years of weekly numbers to see seasonality. The synthetic data here has no real history, so a demo would only show the mechanics, not a real prediction.

**How to test it honestly.** Backtest: hide the last 12 weeks of history, forecast them, compare with a simple baseline (same week last year, or the last average). Keep it only if it beats the baseline. Put it behind the same adapter idea as the language model: one file that takes a series and returns quantiles, so it can be swapped.

**Points to check before using it.** The model weights are published under a modified MIT license (reported, not verified here): your open-source approval process (opensource@acvauctions.com) must confirm it, because only plain MIT is on the approved list. Running it yourself on a CPU means no data leaves your machine.

**What is built (preparation only).** The page `/leadership/forecast` (Leadership) shows the demand of the next 12 months and the hires to anticipate by skill domain and location. The code is in `domain/demand-history.ts` (weekly FTE series), `domain/forecast-model.ts` (model interface, built-in baseline, `backtest`), `services/timestral.ts` (adapter, **off** unless `TIMESTRAL_URL` is set) and `services/demand-forecast.ts` (the screen). No model is downloaded or run. What the adapter expects from the separate CPU service is written at the top of `services/timestral.ts` (our own contract, not Mistral's API; the real Timestral interface is not verified).
- Signed deals stay exact. Each future week = signed + weighted pipeline + "not in the pipe yet" (model forecast minus the two others, never below zero). Hires = forecast demand / target utilisation minus today's FTE; the forecast is never lower than signed + pipeline.
- The built-in baseline is the last value, a damped trend over a year, and the yearly pattern once two years exist; its bands come from how far the series really moved over the same distance in the past.
- `backtest` replays the past (13 weeks ahead, from several dates) and compares with "repeat the last value". On the synthetic data the baseline is about 14% off against 12% for the naive model, with the band holding 60% of the time instead of 80%: the data is random, so no model can win here. The page says so and caps the reliability label at "medium" when a model does not beat the naive one.
- Limits shown on the page: today's team is assumed to stay (no departures, no planned hires); skill domain splits count a person only in their strongest domain; splits are not additive.
- To switch Timestral on: license approval, then a small CPU service that answers the contract, then `TIMESTRAL_URL`. Keep it only if its backtest beats the baseline on **real** history (two to three years of weekly data).

**Verdict.** Useful as a second step for *demand* and *bench* forecasts once real history exists. Not useful for the contract-driven part of staffing. A small proof of concept on real weekly data is the right way to find out.

## 3b. Which model for which job (decided 2026-12-23)

Jean validated: Mistral Embed on profiles and missions, Flash and Nano for the small jobs. Large stays on the chat until Flash is tested on it.

| Job | Model | Why | How | Status |
|---|---|---|---|---|
| Assistant chat | Large | Reliable tool calls; a wrong answer costs trust | Tools filtered by role, up to 5 rounds; test Flash on real questions | Built |
| Read emails and meetings (Inbox) | Flash | One pass, short JSON that code checks (ids must exist, a person accepts) | `MISTRAL_MODEL_INGEST` | Built: set it to a Flash model; until then it uses `MISTRAL_MODEL` |
| Small tasks (reword an alert, short deal summary, sentence to planning filters) | Nano | Short prompt, short answer | Same adapter; the setting `MISTRAL_MODEL_SMALL` exists, no job uses it yet | To build |
| Search by meaning on profiles and missions | Embed | "React" finds front-end people, similar past missions, better candidates | Vectors made once, only changes re-sent, blended into the match score | Built, waits for a key (below) |
| 12-month demand forecast | Timestral | Numbers over time; CPU | Own server, off until licence | Adapter written, off |
| Meeting transcription | Voxtral | Speech to text | Only meetings that ACV's recording policy allows | Idea |

Two corrections to earlier notes: the home briefing is plain code (rules), not a model call, so **only two places call a language model today: the chat and the Inbox reader**. Model names come from Mistral's console (Flash, Nano, Large as shown in the quick-start); versions change, so the model of each job must be a setting, not a constant.

**Design validated by Jean on 2026-12-23 and built** (needs `MISTRAL_API_KEY` to run for real; tested with a fake embedder):
1. *Model per task*: one setting per task (for example `MISTRAL_MODEL_CHAT`, `MISTRAL_MODEL_INGEST`, `MISTRAL_MODEL_SMALL`, `MISTRAL_MODEL_EMBED`), each falling back to `MISTRAL_MODEL`. Alternative: one JSON setting. The first is simpler to read and to change in Railway.
2. *Where vectors live*: a `embeddings` table in the same SQLite file (`kind`, `item_id`, `model`, `text_hash`, `vector` as a float array), filled when an item changes (text hash differs). At 400 profiles and about 350 missions a plain similarity loop in code is fast enough; no vector database. Alternative: compute at start-up and keep in memory only (nothing to migrate, but the tokens are paid again at each restart).
3. *What is embedded*: a profile text (function, seniority, skills with levels, sectors, background) and a mission text (deal name, client sector, role skills and level). Names and emails are left out. Costs, margin and values are never embedded.
4. *Where it is used*: (a) the match score gets a "similar to the role" part next to the exact skill match, with a small weight (to set by testing, today skill is 40 of 100); (b) search and the planning skill filter find close skills; (c) "similar missions" on a deal page. Rights stay in code: results are filtered by the viewer before display.
5. *Honest test*: before keeping it, compare the ranking with and without embeddings on a small set of roles where Jean knows the right people.

**How it works (as built).**
- *Settings*: `MISTRAL_MODEL_CHAT`, `_INGEST`, `_SMALL`, `_EMBED` (`llm/models.ts`, `modelFor`). A job without its own setting uses `MISTRAL_MODEL`, then `mistral-large-latest`; the embedding job only falls back to `mistral-embed`. Model names are the ones of your Mistral console.
- *Storage*: table `embeddings` (`kind` person / role / deal, `item_id`, `model`, `text_hash`, `vector` as float32 bytes). It is created when the database opens if missing (`ADDED_TABLES` in `db/client.ts`), so the demo database does not need a reseed. A seed erases it; run the sync again.
- *What is embedded* (`domain/semantic.ts`): a profile (function, seniority, years, skills with levels, sectors, background), a role of an open deal (seniority, skill and domain, level, on-site days, mission name, client sector, notes), a mission (name, sector and region, delivery mode, roles needed, notes). "Notes" are the descriptions of the staffing requests linked to the deal; **deals have no description field of their own yet**, so a sales CRM description should be added when the CRM sync exists. Names, emails, costs and deal values are never part of a text (tested).
- *Keeping it fresh* (`services/embeddings.ts`): a hash of each text; only new or changed texts are sent, vectors of vanished items are deleted, one audit entry (`embeddings.sync`) records the counts and the tokens billed. Run `npm run embeddings` (reads `.env.local`) or press **Update the index** on the Connectors page (Leadership). Measured on the synthetic data: 1,767 texts, about 106,000 tokens for the first run.
- *Where it is used*: (a) candidate ranking: the profile's rank among the free people gets 15% of the score (`MEANING_WEIGHT` in `domain/match.ts`), with a note "Profile very close to / far from the mission"; used by the deal page, the manager view, the plan and the email draft, **not** by alerts, which stay rules-only. Without vectors the score is exactly what it was. (b) assistant tool `search_by_meaning` (people or missions, filtered by the caller's rights, one query embedded per call, about 20 tokens). (c) "Similar missions" block on the deal page. The planning page has no search box by meaning yet.
- *Manual validation*: on a deal page with open roles, the button **Compare: rules only** (`?meaning=off`) ranks without meaning; each candidate shows `(meaning N)`, where N is the rank 0 to 100 among the free people. With the fake test model, a profile with no skill at all could move above one with a weak skill: with a real model check that the 15% does not promote people who miss the main skill, and lower `MEANING_WEIGHT` or require a minimum skill if it does.

## 3c. Why so many tokens, and the run cost

A token is about four characters. Mistral charges per token, one price for what is sent (input) and a higher one for what the model writes (output). Our calls send far more than they receive. Measured on the app's own prompts (characters / 4, about +/- 30%):

| Action | Tokens in | Tokens out | Why |
|---|---|---|---|
| Chat, simple question | ~3,800 | ~250 | 2 calls, each sends the rules (~330) and 14 tool descriptions (~980); the second adds the tool answer (~1,000) |
| Chat, question with 3 tools | ~12,000 | ~500 | 4 calls; every call resends all earlier tool answers; at most 5 rounds |
| Inbox, one email | ~4,000 | ~250 | Instructions (~350) + list of up to 120 deals and 150 people the model may name (~3,200 for a manager; ~340 for an account lead) + the email |
| Inbox, 1-hour meeting | ~14,000 | ~500 | Same, plus about 10,000 tokens of speech |
| Small task | ~700 | ~150 | Short prompt, short answer |
| Search query | ~20 | 0 | One-off indexing is about 106,000 tokens (400 profiles x 98, 335 missions x 80, 1,032 roles of open deals x 39, measured) |

A pilot of 12 people (8 questions a day, a quarter of them complex, 40 emails and 8 meetings a week) is about 15 million tokens in and 1 million out per month, four fifths of the input on the chat model. Prices are not stored anywhere in the code: the page `/leadership/costs` (Leadership) takes them from the user. Pages, alerts, planning, dashboards and the match score are plain code and cost no tokens.

**Levers**: Flash or Nano for short jobs; a cap on history and pasted text (chat history is cut at 20 messages, nothing caps the pasted text yet); a per-person daily limit; keep tool answers short (already limited to a few rows). **Missing**: the app does not log the `usage` field of Mistral's answers, so real numbers cannot be compared with these estimates yet.

## 4. Guardrails for every use

- **What may go to a model**: follow the data classification. Restricted and highly restricted data (personal records, secrets, current-quarter financials beyond what policy allows) stays out; costs and margins never go into a prompt.
- **Text from outside is untrusted** (emails, meeting notes): it can contain instructions. The model's output is only ever a proposal; code applies rights and confirmation.
- **Show the evidence**: every answer or alert links to the page and the numbers used.
- **Measure**: a small set of real examples per use case, a precision target, a thumbs up or down on each output, a monthly review.
- **Cost and fallback**: a budget per user per day, and a plain rule-based answer when no model is available.
- **Everything logged**: prompt version, model, tools called, who confirmed.
