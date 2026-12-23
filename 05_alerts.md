# Cat's-Eye (Staffing 2027) — Alerts and automation

Status: **v0.2 — built. Leadership alerts are aggregated (see section 2.1).**

---

## 1. Purpose

Move from "go and look at the dashboard" to **"the tool tells you what needs attention"**. Alerts are generated automatically from the data and are shown per persona, with the evidence and a suggested action.

## 2. Alert catalogue (first list)

Severity: **info / warning / critical**. Default thresholds are editable (section 5).

### 2.1 What each role sees (as built)

- **Leadership: aggregated business alerts only** (never a person, drill-down stops at clients): staffing rate below target, revenue at risk, pipeline coverage, skill gap, low margin, client concentration, **open roles delaying revenue (per location)**, **costly bench (per location)**, **quarter revenue below target**.
- **Staffing manager** (own location): roll-off, long bench, over-allocation, unfilled role, weak match, skill gap, time-zone overlap, leave collision, requests waiting.
- **Account lead** (own clients): unfilled role, weak match, contract ending.

### Staffing manager
| Alert | Trigger |
|---|---|
| Upcoming roll-off | A person ends an assignment in ≤ 30 days and has no next assignment |
| Long bench | A person has been unallocated for more than N days |
| Over-allocation | Allocation above 100 % in any week |
| Unfilled role (urgent) | A signed deal has a role without a person and starts in ≤ 30 days |
| Weak match | An active assignment has a match score below 60 |
| Skill gap ahead | Demand (deals and weighted pipeline) for a skill exceeds available supply in the next 90 days |
| Poor time-zone overlap | A remote assignment has less than N hours of overlap with the client |
| Travel conflict | Insufficient travel buffer between two on-site missions, or excessive travel days |
| Leave collision | Leave or absence overlaps an assignment |
| Request waiting | A staffing request is still open after 48 h |

### Account lead (own clients only)
| Alert | Trigger |
|---|---|
| Contract ending | A deal ends in ≤ 60 days and there is no extension or follow-up in the pipeline |
| Role unfilled or late | A role on my deal is not filled and starts soon |
| Request update | A staffing request was accepted, refused or changed |
| Team change | A person on my deal was replaced or reduced |
| Weak match on my deal | A person assigned to my deal has a low match score |

### Leadership
| Alert | Trigger |
|---|---|
| Staffing rate below target | A location is below its staffing-rate target by N points |
| Bench cost high | Cost of unallocated people over a period exceeds a threshold |
| Revenue at risk | Revenue from deals ending next quarter without extension exceeds a threshold |
| Pipeline coverage low | Weighted pipeline covers less than N× the expected bench capacity |
| Low margin | A deal's margin is below a threshold |
| Client concentration | One client exceeds N % of revenue |
| Forecast miss | Forecast revenue is below target for the quarter |

Later (V1): **"Incoming need detected"** — an email or meeting transcript suggests a new need; the alert carries the extracted details for a human to confirm.

## 3. Alert life cycle (built, decision 34)

The status is **shared**: everybody who can see an alert sees who is on it, what was asked and what was answered.

```
new → seen → waiting for a reply → reply received → resolved → archived
                       └→ no reply (after 3 days) → ask again
         snoozed (7 days) and dismissed are side exits
```

- **Who acts:** anyone who can see the alert (an action on an alert the user cannot see is refused). The person who acts becomes its owner.
- **Proposed actions:** an alert proposes actions in other tools (a Slack question to the account lead of the deal, a CRM note, a calendar event); see doc 13. Each one runs only after a click, and the text can be edited first. The Slack question says no figure (no margin, no rate) and is a **simulated direct message** (a webhook cannot post direct messages): nothing leaves the app. Once sent, the alert goes to "waiting for a reply" with a due date (3 days). One question at a time per alert.
- **The answer:** for now a person types in the answer received ("Record the answer"). The small model (if a key is set) reads it and **suggests** resolve, keep open or ask again; the person decides. No key: no suggestion, the person decides alone. Reading real Slack answers needs a Slack app (see TODO).
- **No reply:** after 3 days without an answer, the alert shows "No reply" and offers "Ask again on Slack".
- **Archiving, automatic:** (1) when the cause is gone (person staffed, margin back, request decided) the alert is archived at once, with the reason "cause is gone"; if the cause comes back, the alert is new again; (2) a resolved or dismissed alert is archived after 14 days. Archived alerts stay readable in "Resolved and archived" with who did what.
- **Counter and home briefing** only count alerts that still call for an action: new, answered, or not answered in time. Seen and waiting alerts are being handled.
- **Time:** ages and due dates use the app's own calendar (the demo has a fixed "today"), not the computer clock.
- Duplicates are avoided with a stable key (rule + entity + period).
- Delays are constants in `domain/alerts/workflow.ts` (`NO_REPLY_DAYS`, `ARCHIVE_AFTER_DAYS`, `SNOOZE_DAYS`).

## 4. The Alerts page

```
┌──────────────────────────────────────────────────────────────┐
│ Alerts   [Mine ▾] [Severity ▾] [Type ▾] [Location ▾] [Search]│
├───────────────┬──────────────────────────────────────────────┤
│  3 critical   │ ● CRITICAL  Unfilled role · Deal "…" · starts │
│  8 warning    │   in 12 days · needs: LLM deployment (level 4)│
│  14 info      │   Evidence ▸  Suggested: 3 candidates ▸       │
│               │   [Ask on Slack] [Resolve] [Snooze] [Assistant]│
│ By type       ├──────────────────────────────────────────────┤
│  Roll-offs 6  │ ● WARNING   Upcoming roll-off · 4 people …    │
│  Bench 5      │ ...                                           │
│  Gaps 3       │                                               │
├───────────────┴──────────────────────────────────────────────┤
│ Tab: Rules & thresholds   Tab: Subscriptions   Tab: History   │
└──────────────────────────────────────────────────────────────┘
```

- **List:** sorted by severity then date; filtered by the user's rights (an account lead only sees alerts on his clients).
- **Detail drawer:** the rows behind the alert (people, deal, dates), the numbers, and **suggested actions** (e.g. best candidates with match scores).
- **Ask the assistant:** opens the chat with the alert as context ("why is this happening, what are my options?").
- **Rules & thresholds tab:** edit thresholds and turn rules on or off (Staffing manager for staffing rules, Leadership for financial rules).
- **Subscriptions tab:** per user, which alerts, which channel, how often.
- **History tab:** closed alerts and who handled them.
- A bell with a counter is shown on every page; each persona dashboard embeds its top 5 alerts.

## 5. Automation

| Mechanism | Description |
|---|---|
| **Rule engine** | Each rule is a tested domain function that returns the affected entities with evidence; rules are evaluated nightly and after every data change |
| **Thresholds** | Stored in `alert_rules` (editable, versioned) |
| **Digest e-mails** | Daily or weekly summary per persona, written in English; critical alerts can be sent immediately |
| **Webhook channel** | Optional later: Slack / Teams message |
| **Suggested fixes** | Each alert may carry a ready proposal (e.g. "assign X to role Y"); in V3 the user confirms with one click or by chat (propose → confirm → apply, logged) |
| **No silent actions** | An alert never changes staffing by itself |

Anything sent outside the app (e-mail, webhook) needs an explicit setup and recipients; in the demo it is simulated (an outbox table), nothing is really sent.

## 6. Data model (additions)

- `alert_rules` — id, key, persona, description, params (JSON thresholds), severity, enabled, version
- `alert_cases` (built) — alert_key, shared status, owner, note, snooze date, day of the change, archive reason, the alert as last seen (so an archived alert stays readable)
- `alert_asks` (built) — alert_key, asked by, recipient, Slack message, question, due date, answer, suggestion of the model
- `alert_subscriptions` — user_id or role, rule_id, channel (in-app / email / webhook), frequency
- `outbox` — simulated outgoing messages (demo)

## 7. Open questions

| # | Question |
|---|---|
| A1 | Targets (see `06_dashboards.md`, section 5) feed some leadership alerts: confirm we generate fake targets. |
| A2 | Which alerts matter most for the first demo? Proposal: roll-offs, unfilled roles, over-allocation, skill gap ahead, revenue at risk. |
| A3 | Should an account lead be able to subscribe to alerts on someone else's clients? Proposed no. |
| A4 | E-mail digest: simulated in V0 and real from V1? |
