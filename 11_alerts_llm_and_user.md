# 11 - Alerts that users define and that a language model helps with

Status: **DESIGN for discussion, 2026-12-23. Nothing here is built.** Today's alerts are fixed rules with thresholds that Leadership can edit (doc 05). This document prepares the production version. Decisions to take are listed in section 8.

## 1. Three sources of alerts

| Source | Who writes the logic | When the model is used | Today |
|---|---|---|---|
| **System rules** | The product team | Never | Built (17 rules) |
| **User alerts** | Each user, with a form or in plain words | **Only to write the alert** (plain words -> structured rule). It then runs as plain code | Not built |
| **Detected alerts** | A language model reading text (emails, meeting notes, Slack, deal notes) | Every time new text arrives | Not built |

The model also helps *after* the rules: group, rank, explain and summarise (section 5).

The key choice: **use the model to write rules, not to run them every time.** A rule written once and checked by the user runs cheaply, gives the same answer twice, and can be audited. The model runs at run time only where there is no other way: reading free text.

## 2. User alerts

**Examples**
- "Tell me when a senior RAG person becomes free in London." (a person-level alert for a staffing manager)
- "Warn me when Inditex has more than 3 open roles." (an account lead)
- "Alert me when the bench of any location is above 15%." (Leadership)

**How it works**
1. The user types the sentence, or fills a form (what, where, condition, how often, where to be told).
2. The model turns the sentence into a **structured rule** (section 3), never into code or free SQL.
3. The page shows the rule back in plain words and **today's result** ("this would have fired for 3 people"). The user confirms or edits.
4. The rule is saved and runs on a schedule with **the owner's rights**. A user cannot read, through an alert, anything they could not open in the app. Leadership alerts stay aggregated (no person).

**Where they appear**: the Alerts page, the home briefing, an email or Slack digest, according to the user's preferences (channels, severity, quiet hours, snooze).

## 3. The rule format

A small, closed vocabulary so the model cannot invent things:

```
{ "about":   "person" | "deal" | "client" | "location",
  "where":   [ { "field": "location", "is": "london" }, { "field": "skill", "atLeast": 4, "id": "rag" } ],
  "signal":  "free_capacity" | "open_roles" | "starts_soon" | "ends_soon" | "staffing_rate" | "bench_days" | "margin" | "revenue_vs_target" | ...,
  "when":    { "op": ">=" | "<=" | "changes", "value": 50, "window": "next 30 days" },
  "group":   "none" | "location" | "client",
  "notify":  { "channels": ["app", "email"], "severity": "warning", "frequency": "daily" } }
```

- Each `signal` is an existing domain function (availability, staffing rate, bench cost, open roles...). New signals are added by developers, not by the model.
- The rule is validated against a schema and against the owner's rights before it is saved. Unknown field = refused.
- The same format can hold the 17 system rules, so there is one engine and one catalogue.

## 4. Detected alerts (from text)

**What it finds**: a client unhappy or hesitating, a scope increase, a delay, a person who wants to leave or change, a new need not yet in the CRM, a risk in a meeting.

**How it works**
1. New text arrives (a pasted email, a meeting transcript, later a connector).
2. The model returns structured findings: *type, deal or client, severity, a short quote from the text as evidence, confidence*.
3. Only findings above a confidence level become alerts, **labelled "detected by AI" with the quote**. Lower ones wait in the Inbox for review.
4. Each alert has "useful / not useful". The ratio is the measure of quality and drives the threshold.

**Safety**: the text is untrusted (it can contain instructions). The model can only produce findings; it cannot send, change or apply anything. Findings are matched to deals and clients the viewer is allowed to see.

## 5. The model after the rules

| Job | Result |
|---|---|
| Group related alerts (5 roles open at one client = 1 line) | Fewer, clearer alerts |
| Rank for this user from what they acknowledge, snooze or ignore | The home page shows what they act on |
| Explain in plain words and suggest the next step, with links | Faster action |
| Weekly digest per role | One message instead of a list |

All of it is derived from the rules' output, so it can be checked against the underlying alert.

## 6. Data and engine (production shape)

- **Tables**: `alert_definitions` (id, owner, kind: system / user / detected, spec, enabled, visibility), `alert_events` (one per firing, with evidence and links), `alert_feedback` (useful or not), plus today's `alert_states` (acknowledge, snooze, dismiss per user).
- **Engine**: one runner reads the definitions, runs each with its owner's rights, writes events, and de-duplicates by a stable key (as now). It runs on a schedule and when new data or text arrives.
- **Delivery**: a per-user preference record (channels, severity, quiet hours, digest time) and the connectors (email, Slack) with the same confirmation ladders as today.
- **Versioning**: every definition and every prompt has a version; each event records which one produced it.

## 7. What production needs

| Need | How |
|---|---|
| Quality | A golden set of real examples per alert type; a precision target; a review each month; a switch to turn a detected type off |
| Cost | A daily budget per user and per feature; cache; use a small model for detection and a larger one only for writing rules |
| Privacy | What may go to the model follows the data classification; costs and margins never go into a prompt; text kept only as long as needed |
| Security | Untrusted text; rights checked in code; the model has no write tools in this path |
| Audit | Who created which alert, which model and prompt version produced which event |
| Fallback | If the model is down or no key is set, system rules and saved user alerts keep running; only authoring in plain words and detection pause |
| Testing | Stub model in tests (as today), plus an evaluation run against the golden set before each prompt change |

## 8. Phases and decisions

| Phase | Content |
|---|---|
| 1 | User alerts with the form (no model), one engine for system and user rules, per-user delivery preferences |
| 2 | Plain-words authoring with the preview of today's result; grouping, ranking and digest |
| 3 | Detected alerts from pasted text with the feedback loop; then from connectors |
| 4 | Scheduled agents that prepare plans and drafts from the alerts |

**To decide with Jean**
1. Start with phase 1 and 2 (user alerts), or with detection from text first?
2. Who can share an alert: only the owner, a team, or a role template maintained by Leadership?
3. May a user alert fire for several people (a team alert), or only for its owner?
4. Where should detected alerts land first: a review queue (Inbox) or directly in the alert list with the AI label?
5. Which text sources are allowed for detection (given the recording and data rules)?
6. Do Leadership user alerts stay aggregated as well (no person)? (recommended: yes)
