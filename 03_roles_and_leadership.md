# Cat's-Eye (Staffing 2027) — Roles, rights and leadership numbers

Status: **DRAFT v0.1 — for discussion.** Data is synthetic, but it is built to behave like the real thing (including cost and margin) because leadership needs those numbers in the end.

---

## 1. The three roles

| Role | Mission | Typical questions |
|---|---|---|
| **Account lead** | Responsible for one or several **clients**; sells and runs the relationship | "Can I get a backend expert on client X in March?" · "Can I have someone **part-time**?" · "Is my mission well staffed?" · "When does my contract end?" |
| **Staffing manager** | Responsible for **staffing the missions**; owns who goes where | "Who is on the bench next month?" · "Best candidates for this role?" · "Who rolls off soon?" · "Who is over-allocated?" |
| **Leadership** | Wants **the numbers** (see section 4) | "Revenue by location?" · "Margin by client?" · "Staffing rate vs last quarter?" · "How much revenue is at risk?" |

The same three roles drive **both** the web app views and the **LLM personas** (V2): each role gets its own assistant behaviour, vocabulary and data access.

## 2. Rights matrix

| Data / action | Account lead | Staffing manager | Leadership |
|---|---|---|---|
| People: names, skills, seniority, sectors | **Own people + available people only** | **Own location + available people** | Yes |
| People: availability and allocations | **Own people + available people only** | **Own location + available people** | Yes |
| People: daily cost / salary (dummy) | **No** | **No** | **Yes** |
| Deals: days, roles, dates | Own clients only | All | All |
| Deals: value ($), revenue | Own clients only | **No** | All |
| Margin | **No** | **No** | **Yes** |
| Pipeline | Own clients only | All (days & roles) | All |
| Company-wide KPIs | **No** | Staffing KPIs only | **All** |
| Ask "can I get staffing?" (create a **staffing request**) | **Yes** | Yes | Yes |
| Decide and change staffing (V3) | **No** | **Yes** | Override only |
| Create / edit LLM skills (see doc 02) | Own, limited | Own and shared | All |
| Manage users, roles, skill catalogue | No | No | Admin function (to define) |

Rule of thumb: **a role never sees more than its rights, in the app and in the chat.** The chat uses the caller's rights, not its own.

Dashboards per role are described in `06_dashboards.md`.

## 3. Key flow to design first: the staffing request

1. Account lead asks (app or chat): *"2 backend engineers, one senior, 50% from 1 March for 3 months, client X, banking."*
2. System answers immediately: feasible or not, candidates with **match score** and explanation, partial options (e.g. part-time, later start, one junior instead of mid).
3. Account lead can **submit a staffing request** with the chosen option.
4. Staffing manager sees the request, decides, and assigns (V3: via conversation).
5. Everything is logged (who asked, who decided, why).

*(Detailed user flows are the next discussion.)*

## 4. Important information for leadership

### 4.1 Numbers leadership must be able to see

| Block | Numbers |
|---|---|
| **Revenue** | Recognised revenue per month · by location · by client · by sector · by deal · year-to-date vs target |
| **Backlog & pipeline** | Signed backlog (days and $) · weighted pipeline · pipeline coverage of next quarters |
| **Utilisation** | Staffing rate (global, per location, per seniority, per skill) · bench in people and in days |
| **Margin** *(needs cost data)* | Margin per deal / client / location · average daily rate vs average daily cost · cost of the bench |
| **Risk** | Revenue at risk from contracts ending (roll-off forecast) · unfilled roles on signed deals · concentration (share of top clients) |
| **Forecast** | Next 13 weeks staffing and revenue · next 12 months revenue (signed + weighted pipeline) |
| **Quality** | Share of assignments with a good match score · list of weak matches |

### 4.2 Cost data (dummy, but modelled realistically)

- Each person has a **daily cost rate** (derived from a fake salary band by seniority and location, plus a small variation).
- **Margin** = revenue recognised − (cost rate × days allocated). **Bench cost** = cost rate × unallocated available days.
- Costs are visible to **Leadership only**.
- All of it is synthetic. If this project ever moves to real data, salary and cost information is a restricted category and must be approved before any use.

### 4.3 Revenue attribution (decision)

Revenue is **not** attributed with a fixed rule: **it depends on the deal**.
Each deal carries its own split by location (e.g. 60 % Paris / 40 % New York). If no split is set, the default is the share of delivered days by the location of the people assigned. Leadership numbers by location use these splits.

## 5. Open points

- Decided: the Staffing manager does **not** see deal values. An Account lead and a Staffing manager see **their own people plus available (bench) people**, never cost.
- "Own people" = for an Account lead, people assigned to his deals; for a Staffing manager, people of **his location** (decided: one Staffing manager per location, e.g. the Paris one allocates Paris resources). A role needing someone from another location goes through a **request** to that location's Staffing manager.
- Who administers roles and the skill catalogue?
