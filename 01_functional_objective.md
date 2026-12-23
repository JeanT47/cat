# Cat's-Eye (Staffing 2027) — Functional objective

Status: **DRAFT v0.1 — for discussion, nothing is built yet.**
Companion document: `02_technical_architecture.md`.
All data in this project is **synthetic** (fake people, fake clients, fake contracts).

---

## 1. Why this tool

We run an operational team of **Forward Deployed Engineers (FDEs)** placed on client missions across **several locations / time zones** and **several clients**. Today, answering basic questions requires stitching spreadsheets and asking around:

- Who is free, when, and where?
- Is the person on this mission really the right fit (skills, seniority, sector, time zone)?
- How much of the team is billable right now, and what will it look like in 3 months?
- How much revenue does each location generate?

**Goal:** one tool that shows where staffing stands, whether people and missions match, and what is coming — then, step by step, lets users get information and make changes by simply talking to it.

## 2. Users (to confirm)

| Who | What they need |
|---|---|
| **Account lead** | Responsible for one or several clients: can I get staffing (full or part-time) for my client? is my mission well staffed? |
| **Staffing manager** | Responsible for staffing the missions: bench, roll-offs, best candidates for a need |
| **Leadership** | The numbers: revenue, margin, staffing rate, risk, forecast |

These 3 roles are both **user roles** (views and permissions) and **LLM personas** (V2). Details and rights matrix: `03_roles_and_leadership.md`.

## 3. Scope by version

| Version | Theme | In scope |
|---|---|---|
| **V0** | **Visibility** | Fake databases + dashboards: staffing rate, skills-to-mission match quality, revenue per location, pipeline, upcoming roll-offs |
| **V1** | **Ingestion** | Feed the tool from **emails and meeting transcripts** to detect incoming needs / meetings / changes (suggested, validated by a human) |
| **V2** | **LLM front end** | Chat interface to query and analyse the data, behind **3 user roles** (read-only analysis) |
| **V3** | **Agentic** | Speak to the interface to **modify staffing** (propose, confirm, apply); every action is audited |

Each version must be demoable on its own. We do not start V(n+1) before V(n) is agreed.

## 4. V0 in detail

### 4.1 Questions V0 must answer

1. **Where is staffing at?** For any period and filter (location, seniority, skill): % staffed, % on bench, who and when.
2. **Is the match good?** For each assignment: how well do the person's skills, seniority, sector background and time zone fit the role required?
3. **What is the revenue picture?** Revenue per location, per client, per sector, per month; contracted vs pipeline-weighted.
4. **What is coming?** Contracts ending in the next 30/60/90 days, predicted bench, and unfilled roles on signed contracts.

### 4.2 Core data (4 logical databases, fake)

| # | Domain | Content |
|---|---|---|
| 1 | **Ops data** | Name, email, location / time zone, function, seniority (junior, mid, senior, manager, partner), years of experience, background, sectors worked in (e.g. banking, insurance, energy, public…), key skills (product, back end, front end, cybersecurity, on-premise…) with a level |
| 2 | **Client / contract data** | Fictional client, sector, size, contract value ($), number of days, FTE required and their profiles (e.g. 1 manager, 2 junior, 1 backend expert), start / end dates, delivery location |
| 3 | **Pipeline** | What might be sold soon: client, estimated value, days, roles needed, stage, probability, expected start |
| 4 | **Current activity** | Who is assigned to what, from when to when, at what %; plus a **prediction of contract end / extension** |

Volumes for the demo (validated): **400 people**, 5 locations, ~120 clients worldwide, **300 deals**, **50 pipeline opportunities**; includes travel and work schedules. Full detail: `04_fake_data_spec.md`.

### 4.3 Key definitions (to validate — these drive every number on screen)

| Metric | Proposed definition |
|---|---|
| **Staffing rate** | Allocated working days ÷ available working days (excluding leave and public holidays) over a period |
| **Bench** | Available person-days not allocated to any contract |
| **Match score** (0–100) | Weighted fit of person vs. role: required skills & level, seniority, sector experience, time-zone overlap with the client. Weights are configurable and visible |
| **Revenue (recognised)** | Contract value ÷ days sold = daily rate; revenue per month = rate × days actually delivered in that month |
| **Revenue per location** | **Depends on the deal**: each deal carries its own split by location; default = share of delivered days by the assigned people's location |
| **Margin** | Revenue recognised − (daily cost rate × days allocated); Leadership only |
| **Weighted pipeline** | Estimated value × stage probability |
| **Roll-off forecast** | Planned end date, adjusted by the estimated probability of extension |

### 4.4 Explicitly out of V0

Real data (everything is synthetic), timesheets, performance reviews, user-editable staffing (that is V3), email / transcript ingestion (V1), any LLM.

## 5. Principles

- **Explainable numbers**: every KPI can be clicked down to the rows behind it.
- **Time-zone aware**: availability and meetings are reasoned in each location's own zone; overlap with the client's working hours is part of the match.
- **Human in the loop**: suggestions from emails (V1) and actions from the agent (V3) are confirmed before they change anything.
- **Synthetic by design**: no real personal data enters this project. Dummy **cost / salary bands are included** because leadership needs margin numbers (Leadership-only visibility, see doc 03); there are no performance-evaluation fields.

## 6. Success criteria for V0

- A new viewer understands the staffing situation in under 2 minutes.
- Match score ranks obviously good / bad assignments in the fake data as expected (we plant a few on purpose).
- Staffing rate, revenue by location and roll-off forecast reconcile with the underlying rows.
- The demo can be rebuilt from scratch with one command (reproducible fake data).

## 7. Open questions

| # | Question |
|---|---|
| Q1 | One person on several missions at once (split %)? Proposal: yes, allocation expressed in %. |
| Q2 | Contract-end prediction (when each mission will end / be extended, so we see who becomes free): simple rules for V0 are proposed — OK? |
| Q3 | Who is the audience of the PowerPoint (leadership, team, clients)? Drives level of detail. |

## 8. Next step

See `README.md` for the current status. Order of work: agree these documents → user flows (screens per role) → only then build V0.
