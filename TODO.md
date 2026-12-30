# Cat's-Eye - TODO

Last updated: 2026-12-22. Items marked **to validate** need Jean's go before any code (architecture rule).

## Next session (Jean's plan)

- [ ] Demo walk-through: how it works, per role
- [ ] Write `07_user_flows.md` and review the flows together
- [ ] Test the functions; review how the **match score** grading was done (`domain/match.ts`)
- [ ] Review the codebase together

## Matching cards: built (2026-12-30)

- [x] Go / No go cards per deal, why on a No go, answers kept, plan and proposal from the Go answers (doc 16)
- [ ] Try it with Jean: card wording, order of the candidates, reasons list
- [ ] A page that reads the answers (most frequent reasons); then rule suggestions validated by Leadership

## Staffing proposals from the chat: built (2026-12-30)

- [x] Card under the chat answer, Apply with a confirmation that shows what goes out, Share for validation, Validations page (doc 15)
- [ ] Look at how it feels with Jean: wording of the cards, the share panel inside the small chat on the home page (the Expand button helps)
- [ ] Reminders when a validation waits; apply across locations; real Slack DMs
- [ ] Log the tokens really billed for each chat answer (a question about a deal costs about 27,000 tokens in)

## Skills life cycle: built (2026-12-24)

- [x] Draft / review / active / retired, personal or shared, reviewer by audience, warnings, switch-off, history (doc 14)
- [ ] Skills learnt from repeated sequences (after the demo), usage count per skill
- [ ] Step 3 (agent that investigates and proposes actions) needs the real Mistral key and test cases

## Alerts: Leadership rework: built (2026-12-23)

- [x] Leadership sees aggregated alerts only; person-level rules removed for Leadership; new rules open-roles-impact, bench-cost, revenue-forecast; Clients page as the lowest level
- [ ] Review the thresholds with Jean (skill gap gives 11 alerts, bench cost and open roles are about the same in every location because the data is synthetic)
- [ ] Leadership can still open People and Planning from the menu (rights in doc 03); decide if they should be removed for Leadership

## Production alerts and models (to decide, see docs 10 and 11)

- [ ] Decide the order: user alerts first, or detection from text first (doc 11, section 8)
- [ ] Quick win to propose: ask in words, get a filtered planning (language model fills the filters only)
- [x] 12-month forecast page built (`/leadership/forecast`): series, model interface, baseline, backtest, Timestral adapter (off), hiring needs
- [ ] Timestral proof of concept: license approval first (opensource@acvauctions.com), then a small CPU service for the contract in `services/timestral.ts`; needs real weekly history; keep only if it beats the baseline in the backtest
- [ ] Forecast: take departures and planned hires into account; map people to several skill domains instead of the strongest one; forecast alert (hires needed in under 3 months) once thresholds are decided
- [x] Embeddings on profiles, roles and missions + one model setting per job: built (tested with a fake model)
- [ ] Run the first real index with a Mistral key (`npm run embeddings`), then validate by hand with "Compare: rules only" on several deals; tune or drop `MEANING_WEIGHT` (15%)
- [ ] Search by meaning box on the planning and people pages (only the assistant tool and "Similar missions" exist)
- [ ] Add a `description` to deals when the CRM sync exists, so missions are embedded with their real description
- [ ] Log the `usage` of every Mistral answer (tokens in/out per task and per person), then compare with the estimates on `/leadership/costs`
- [ ] Test Flash on the chat and on the Inbox reader with real examples before switching the default
- [ ] Golden set of real examples for each model use, with a precision target

## Performance (see 12_performance.md)

- [x] Review done: dev server on Turbopack, forecast 2.0 s to 0.3 s, manager page 0.35 s to 0.1 s, faster dates
- [ ] Compute forecast and alerts in the background after a data change; keep the alert counter in memory
- [ ] Memoise the staffing and revenue views by period, dimension and filters
- [ ] Stream the chat answer once Mistral is connected

## Interactive demo (ideas, to discuss before building)

- [ ] A guided tour: a "Demo" button with 5 steps (open home as leadership, sign a deal from a pasted meeting, see the Slack message, switch to the staffing manager, find who is available for the new role, apply the plan)
- [ ] A scenario switcher that resets the data to a known state and starts at a step
- [ ] A "what if" simulator on the planning: drag a mission or pick a person and see the staffing rate and alerts change before confirming
- [ ] Live meeting simulator: paste or play a scripted transcript line by line and watch the proposals appear in the Inbox
- [ ] A role-play mode: the assistant answers from canned answers when no Mistral key is set, so the chat is demoable offline

## Planning view: built (2026-12-23), to review with Jean

- [x] `/planning` for staffing managers and Leadership: zoom, filters, group by team / client / seniority / time zone, colour modes, responsive
- [x] Skill and level filter, "who is available between two dates", agenda of starts and ends (default on phones), filters kept in the address, windowed rows (400 people load in about 1 s)
- [ ] Confirm what "team" means (built as the person's function; could be the people of a deal)
- [ ] Ideas: drag a mission to change dates (with confirmation), show bench gaps between missions, export, link from a roll-off alert to the planning filtered on that person

## Connectors page: built (2026-12-23)

- [x] `/connectors` (Leadership): catalogue with status, settings present or missing, how to connect. Real status for Mistral, Slack, Resend; the others are demo or planned
- [ ] Real connectors are still to build (next section)

## Connectors to existing tools (targets, shown dashed on the deck; decision 25)

- [ ] Sales CRM / ERP: one-way deal sync (the sales tool stays the source of truth for deals)
- [ ] Meeting tools (Zoom, Teams): transcripts into the Inbox (mind ACV recording rules: no confidential or financial content, no C-level meetings, no Q&A)
- [ ] Notion, email: notes and emails read into proposals
- [ ] Real Slack (webhook needs ACV security approval: security@acvauctions.com)
- [ ] MCP server exposing the tools with per-user rights (discuss the plan first)

## Presentation

- [ ] Open `deck/cats-eye-presentation.pptx` (14 slides) in PowerPoint and check the layout: never rendered here (no LibreOffice); slides 5, 7, 10 and 12 first
- [ ] Old one-pager: `deck/cats-eye-architecture-flows.pptx` (2 slides)

## Alert follow-up: next steps

- [ ] Read the answers from real Slack: a Slack app with a bot token, the scopes to read direct messages, and the events endpoint (the webhook of today only posts to one channel); then `recordReply` is called by the endpoint instead of by a person
- [ ] Doc 13, section 3: the agent that proposes actions (step 3), skills life cycle and moderation (step 4), learning from decisions, real MCP servers, quota and kill switch per connector
- [ ] "Create a hiring plan" as an action on the skill-gap alert (reuse the forecast hiring needs)
- [ ] Delays (3 days, 14 days) editable on the rules page
- [ ] Questions for more alert types (weak match, long bench) once the right person to ask is decided

## Not verified yet

- [ ] Mistral (chat, skills, text reading), Resend and Slack paths: only tested with stubs, no keys set (Jean puts them in `app/.env.local`)
- [ ] Deck `deck/cats-eye-architecture-flows.pptx`: validated as a file, never rendered (no LibreOffice); look at both slides
- [ ] Full-screen chat button on the home page

## Smaller ideas

- [ ] Make the "what is not working" thresholds (70%, $100k, 20%, 10%) editable
- [ ] Reduce alert noise: ~55 critical alerts, weak match is the biggest group
- [ ] Known limitations list: `08_api_and_code_reference.md` section 7
