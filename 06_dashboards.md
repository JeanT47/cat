# Cat's-Eye (Staffing 2027) — Dashboards per persona

Status: **v0.3 — built. Layouts as described; the home page is now the assistant (section 1).**
Companion documents: `03_roles_and_leadership.md` (rights), `05_alerts.md` (alerts), `04_fake_data_spec.md` (data).

---

## 1. Common rules

- **One home per persona: Cat's-Eye, the assistant.** After login `/home` shows the most important items for that person (alerts grouped per rule, requests waiting, Inbox proposals, Slack drafts, answers to own requests), each with a link and an "Ask Cat's-Eye" button, and a chat for any other question. The role dashboards (Leadership tabs, Opportunities & forecast, My clients) stay one click away in the menu. The persona decides the menu, the data rights and the assistant's behaviour.
- **Period:** default is the **current quarter**. Every dashboard can be re-filtered to a month, a year or a custom range, including periods before or after the current one.
- **Everything is drillable.** Any number opens the rows behind it (people, deals, dates). Breakdowns can be chained (e.g. Location → Account lead → Deal → Person) with a breadcrumb to go back.
- **Targets are an overlay**, not a separate page: wherever a metric has a target, the target and the gap are shown next to the actual value (definitions in section 5).
- **Alerts:** a bell on every page and the top 5 alerts embedded in each home (`05_alerts.md`).
- **Look:** Cat's-Eye, orange brand colour; status colours (green / amber / red) are separate from the brand orange and always come with an icon or label.

## 2. Leadership — two tabs

### 2.1 Tab "Staffing"

**Question answered:** how well are people staffed, where does it work and where does it not?

**Filters:** period · location · staffing manager · account lead · client sector · client size · client region · seniority · skill domain · function.

**Break down by** (one choice, then click a row to go one level deeper):
Location · Staffing manager · Account lead · Client sector · Client size · Client region · Seniority · Skill domain · Function.
*(Since there is one staffing manager per location, "by staffing manager" and "by location" give the same groups for staffing; both stay for clarity.)*

```
┌────────────────────────────────────────────────────────────────────────┐
│ Staffing │ Revenue            Period [Q1 2027 ▾] [filters ▾]  [bell]   │
├──────────────┬──────────────┬──────────────┬───────────────────────────┤
│ Staffing rate│ Bench (days) │ Unfilled     │ Weak matches              │
│ 78 % / 82 %  │ 4 210        │ roles: 17    │ 9 % of assignments        │
├──────────────┴──────────────┴──────────────┴───────────────────────────┤
│ Staffing rate by [Location ▾]      > Location > Account lead > Deal    │
│ Segment   │ People │ Staffed │ Target │ Gap │ Forecast │ Trend │ Status│
│ Paris     │ 104    │ 87 %    │ 85 %   │ +2  │ 84 %     │ ╱╲╱   │ ●     │
│ London    │ 83     │ 76 %    │ 82 %   │ -6  │ 70 %     │ ╲╱╲   │ ●     │
│ ...       │        │         │        │     │          │       │       │
├──────────────────────────────────────┬─────────────────────────────────┤
│ Rate over time vs target             │ What is not working              │
│ 13 weeks back + 13 ahead;            │ Ranked segments with the biggest │
│ signed only vs signed + pipeline     │ gap and the drivers: roll-offs,  │
│                                      │ bench, unfilled roles, skill gap │
└──────────────────────────────────────┴─────────────────────────────────┘
```

- **Forecast:** two lines — *signed only* (certain) and *signed + weighted pipeline* (potential).
- **"What is not working":** automatically ranks the worst segments and states why (e.g. "Singapore −13 pts: 11 roll-offs in April, no pipeline for on-prem skills"), each with a link to the detail.

### 2.2 Tab "Revenue"

**Question answered:** how much do we sell and deliver (volume), at what price (value), and where does it not work?

**Same filters and same "break down by" as the Staffing tab.**

| Block | Content |
|---|---|
| Value | Revenue recognised · signed backlog · weighted pipeline · average daily rate · margin % |
| Volume | Days delivered · days sold · FTE staffed |
| Versus target | Revenue vs target and gap per segment |
| Variance split | Revenue gap = **volume effect** (fewer or more days) + **rate effect** (lower or higher daily rate) |
| Over time | Monthly revenue: actual, signed future, weighted pipeline, target |
| What is not working | Deals with low margin · segments where the rate is falling · volume shortfall · client concentration; each opens the deal list |

Revenue per location follows each deal's own split by location (doc 03, section 4.3).

## 3. Staffing manager (own location) — "Opportunities & forecast"

**Question answered:** what is about to happen in my location and what do I need to do about it?

```
┌────────────────────────────────────────────────────────────────────────┐
│ Paris — Staffing manager                      Period [next 13 wks ▾]   │
├────────────────────────────────┬───────────────────────────────────────┤
│ Coming up (timeline)           │ People                                │
│ starts ▲  ends ▼ per week      │ Staffed 87 · Partly 6 · On bench 11   │
│ roll-offs in the next 90 days  │ Bench list with skills and free date  │
├────────────────────────────────┴───────────────────────────────────────┤
│ Opportunities needing staff (signed + pipeline)                        │
│ Deal │ Client │ Stage/prob. │ Start │ Roles │ Best candidates │ Actions │
│ ...                                  [Prepare staffing] [Draft email]  │
├────────────────────────────────────────────────────────────────────────┤
│ Forecast: staffing rate by week/month (signed vs + pipeline),          │
│ bench by seniority and skill, skill gaps ahead                         │
└────────────────────────────────────────────────────────────────────────┘
```

**Action buttons**
| Button | What it does |
|---|---|
| **Prepare staffing** | Opens a **draft staffing plan** for the deal: proposed person per role with match scores, alternatives, travel and time-zone notes. Nothing is assigned until the manager validates (and in V0 the draft stays a draft). |
| **Draft email** | Opens an editable email draft (to an account lead, a person, or another location's staffing manager). In the demo it goes to a simulated outbox; real sending always needs an explicit confirmation each time. |
| **Request from another location** | Sends a staffing request to the staffing manager of the location that has the skill. |

## 4. Account lead — "My clients" page

**Question answered:** can I get the staffing I need for my clients?

```
┌────────────────────────────────────────────────────────────────────────┐
│ My clients                                                  [bell]     │
├──────────────────────────────────────┬─────────────────────────────────┤
│ My leads and deals                   │ Available people                │
│ Deal │ Stage │ Start │ Roles/staffed │ Filter: skill · location · date │
│ ...                                  │ Person · skills · free from     │
│ contracts ending soon highlighted    │ match score for the selected    │
│                                      │ role                            │
├──────────────────────────────────────┴─────────────────────────────────┤
│ Assistant (chat, em-AI style)                                          │
│ "Can I get a senior LLM engineer, 50 %, from March for client X?"      │
└────────────────────────────────────────────────────────────────────────┘
```

- Sees only **his own clients** and **available people** (never cost, never other people's allocations).
- The chat is a ChatGPT-like assistant, as in em-AI, to ask in natural language; the answer is built from the same numbers as the page.
- A feasible request can be turned into a **staffing request** to the Staffing manager of the relevant location.

## 5. Targets (overlay and model)

A **target** is a goal fixed in advance (e.g. "Paris staffed at 85 %").

| Target | Scope | Period | Example (fake) |
|---|---|---|---|
| Staffing rate | global, location, seniority | quarter | Paris 85 %, London 82 %, New York 80 %, San Francisco 80 %, Singapore 78 % |
| Revenue | global, location | month / quarter / year | per location |
| Margin % | global, location | quarter | 35 % |
| Bench cost ceiling | global, location | quarter | $ amount |
| Pipeline coverage | global, location | next quarter | ≥ 2.0× expected bench capacity |
| Average daily rate | global, location | quarter | $ amount |

- Stored in a `targets` table (scope, metric, period, value, set by / at); edits are versioned and logged. Leadership edits; a Staffing manager sees only his own location's targets.
- **Status:** *on track* (actual or forecast ≥ target) · *at risk* (up to 5 points below) · *off track* (more than 5 points below).

| Metric | Definition |
|---|---|
| Staffing rate (actual) | Allocated days ÷ available days, over the period, up to today |
| Staffing rate (forecast) | Same for the rest of the period, using planned assignments (signed only) or plus weighted pipeline |
| Gap | Actual (or forecast) minus target, in percentage points |
| Bench cost | Cost rate × unallocated available days (Leadership only) |

## 6. Look and feel

- Orange for brand, buttons and selected items; warm neutrals and dark text for contrast; to validate on a first mockup.
- Charts: one orange series for "actual", dark neutral for "target", dashed line for "forecast".

## 7. Open questions

| # | Question |
|---|---|
| T1 | **Client type** for breakdowns: sector, size and region — anything else (new vs existing client, strategic account)? |
| T2 | The Account lead page includes a chat, which is the V2 piece. Do we keep the chat for V2 and show the page without it in V0 (recommended), or bring a first simple chat forward? |
| T3 | Email actions: drafts and a simulated outbox in the demo — OK? |
| T4 | Staffing manager "Prepare staffing": does he also need to compare two alternative plans side by side? |

---

## Planning view (staffing manager and leadership)

Page `/planning`. One row per person, one bar per mission, absences hatched, a line for today.

- **Main reading:** people with the soonest start or end come first; the four numbers on top count who starts soon, ends soon, is free today.
- **Zoom:** Days / Weeks / Months / Quarters, plus - and +, "Fit 3 months", "Today", and Ctrl or Cmd + scroll.
- **Filters:** person name, client, team, and "Start or end soon", "Starting soon", "Ending soon", "Free today".
- **Group by:** team (function), client, seniority, or **time zone** (each group shows the UTC offset and the hours ahead of or behind your location).
- **Colours:** by starting / ending, by client, by **time-zone overlap** with the client (green 6 h or more, amber 3 to 6 h, red under 3 h), or remote / on-site.
- **Responsive:** on a phone the names column narrows, the timeline scrolls sideways and opens zoomed to about three months.
- A staffing manager sees his own location; Leadership picks a location or all of them. No cost or deal value is ever sent to the page.
