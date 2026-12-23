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

## 3. Alert life cycle

`open` → `acknowledged` → `snoozed (until date)` → `resolved`
- **Auto-resolved** when the underlying condition clears (e.g. the person gets staffed).
- **Dismissed** by a user with a reason (kept for audit).
- Duplicates are avoided with a stable key (rule + entity + period).

## 4. The Alerts page

```
┌──────────────────────────────────────────────────────────────┐
│ Alerts   [Mine ▾] [Severity ▾] [Type ▾] [Location ▾] [Search]│
├───────────────┬──────────────────────────────────────────────┤
│  3 critical   │ ● CRITICAL  Unfilled role · Deal "…" · starts │
│  8 warning    │   in 12 days · needs: LLM deployment (level 4)│
│  14 info      │   Evidence ▸  Suggested: 3 candidates ▸       │
│               │   [Acknowledge] [Snooze ▾] [Ask the assistant]│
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
- `alerts` — id, rule_id, dedupe_key, entity_type, entity_id, severity, status, payload (evidence JSON), first_seen, last_seen, resolved_at
- `alert_actions` — alert_id, user_id, action (ack / snooze / dismiss / comment), note, at
- `alert_subscriptions` — user_id or role, rule_id, channel (in-app / email / webhook), frequency
- `outbox` — simulated outgoing messages (demo)

## 7. Open questions

| # | Question |
|---|---|
| A1 | Targets (see `06_dashboards.md`, section 5) feed some leadership alerts: confirm we generate fake targets. |
| A2 | Which alerts matter most for the first demo? Proposal: roll-offs, unfilled roles, over-allocation, skill gap ahead, revenue at risk. |
| A3 | Should an account lead be able to subscribe to alerts on someone else's clients? Proposed no. |
| A4 | E-mail digest: simulated in V0 and real from V1? |
