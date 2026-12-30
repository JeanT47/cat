# 16 - Matching cards (Go / No go)

A page for staffing managers and Leadership to staff a deal one card at a time, like swiping: the mission on one side, a candidate on the other. Decision 39 in the README.

## 1. How it works

1. **Matching** (menu) lists signed deals that have not ended and still have open roles, soonest start first.
2. Open a deal: its open roles come one by one, each with its best 5 candidates (same score as the deal page).
3. **Go** (swipe right, → key, button) puts the person on the role and moves to the next role. **No go** (swipe left, ← key, button) asks **why** (needed elsewhere, skill, seniority, place, sector, client, other, or no reason) and shows the next candidate.
4. A person who got a Go is not shown for another role of the same deck. **Undo** takes back the last answer on screen.
5. At the end: the list of picks, then **Make the plan**. The Go answers become a draft staffing plan and its proposal, shown as the usual card: **Apply** (after a confirmation) or **Share for validation** (doc 15).

A swipe never changes staffing: only Apply does.

## 2. What a card shows

The mission (role, share of time, minimum level, days on site, client, sector, dates, place) and the candidate (profile, place, free capacity at the start, three best skills, years in the sector, total score, the five parts of the score with bars, and the reasons). **No cost, daily rate or deal value.** A staffing manager only sees candidates of their own location; Leadership sees everybody. Account leads do not have the page.

## 3. What is kept (the memory)

Every answer is saved in `match_decisions`: deal, role, person, Go or No go, the reason of a No go, the score shown, who and when. A No go is **only hidden for the session**: the person can come back another day. The answers are not used for anything yet; they are the base for what comes after the demo (decision memory, then suggestions to change a rule that Leadership validates, see doc 13).

## 4. Where it lives

| Piece | File |
|---|---|
| Walk through a deck, reasons (pure, tested) | `domain/matching.ts` |
| Deck, answers, plan from the Go answers | `services/matching.ts` |
| Card and swipe | `components/SwipeDeck.tsx` |
| Pages | `/matching`, `/matching/[dealId]` |
| API | `POST /api/matching` with `action` = `answer` or `plan` |
| Table | `match_decisions` (created on start) |

## 5. Not built yet

- A page to read the answers and see which reasons come back most.
- Suggestions that use the answers (after the demo).
- Candidates from other locations for a staffing manager (a request is still needed for them).
- A shared-with-colleagues swipe session.
