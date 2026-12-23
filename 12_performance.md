# 12. Performance review (2026-12-23)

Jean: "c'est super lent". This page says what was measured, what was slow, what was changed and what is left.
Times are server response times measured with `curl` on the development machine (a shared virtual machine that also ran other jobs), for pages with the demo data (400 people, 350 deals).

## 1. What "slow" was made of

| Cause | Where | Effect |
|---|---|---|
| **The development server** | `npm run dev` | First visit of a page: 5 to 13 seconds (the page is compiled on the way). Every later visit: 0.2 to 0.9 s. A dev server kept running for two days had grown to **5.4 GB of memory**. A browser that asks for a page file during a compile can time out: that is the `ChunkLoadError` seen on the planning page. |
| **The forecast page** | `services/demand-forecast.ts` | 2.0 s when computed (once per data change). |
| **A regression of mine in the search by meaning** | `services/embeddings.ts` | About 250 ms on the manager page and every page that ranks candidates (see 3.2). |
| **Date arithmetic** | `domain/dates.ts` | The dashboards call it millions of times; it built a `Date` object each time. |

The pages themselves were not the problem: in a production build almost every page answered in 0.02 to 0.2 s before any change.

## 2. Before and after

Production build (`npm run prod`), server time of the first visit after a start:

| Page | Before | After |
|---|---|---|
| Leadership forecast | 2.02 s | **0.28 s** |
| Manager home (Paris) | 0.35 s | **0.10 s** |
| Deal page | 0.17 s | **0.06 s** |
| Leadership staffing | 0.19 s | 0.16 s |
| Leadership revenue | 0.17 s | 0.14 s |
| All other pages | 0.02 to 0.12 s | 0.02 to 0.12 s |

In the code (one call, in-process):

| Function | Before | After |
|---|---|---|
| Weekly demand series (132 weeks) | 671 ms | **41 ms** |
| Forecast, cold | 2,047 ms | **226 ms** |
| Manager view (Paris) | 340 to 408 ms | **40 to 130 ms** |
| Staffing view | 151 ms | **100 ms** |
| Revenue view | 164 ms | **101 ms** |

Development server (`npm run dev`):

| | Before (webpack, up for two days) | After (Turbopack, fresh) |
|---|---|---|
| First visit of a page | 5 to 13 s | **1 to 3 s** (the very first one after a start: about 11 s) |
| Later visits | 0.2 to 0.9 s | 0.5 to 1.0 s |
| Memory after start | 5.4 GB after two days | 1.8 GB |

## 3. What was changed

1. **`npm run dev` now uses Turbopack** (`next dev --turbopack`): pages compile in 1 to 3 s instead of 5 to 13 s. All 14 pages of the three roles were opened in a browser afterwards: no error. The dev server was restarted from scratch (the old one was holding 5.4 GB).
2. **The search-by-meaning cache no longer queries the database for every role** (`services/embeddings.ts`). The check that tells whether another process wrote new vectors ran on every call, for every role of every page. It now runs at most once every 2 seconds. The page that decides whether to show the "Compare" button no longer computes all the closeness values. Vectors are kept as `Float32Array` (4 times lighter than a list of JavaScript numbers), and the status of the index reads only the hashes, not the vectors themselves.
3. **The weekly demand series is computed once per deal, not once per role and week** (`domain/demand-history.ts`): day numbers are compared instead of dates, and the working days of a deal in a week are counted once for all its roles. Result identical (tests unchanged), 16 times faster.
4. **Date arithmetic with integers** (`domain/dates.ts`): `toDayNumber`, `fromDayNumber` and `weekday` no longer create a `Date`. A test checks every day from 1990 to 2070 against the `Date` object, and that an impossible date still gives `NaN`.
5. **A value moved out of a loop** in the manager view (the list of the location's assignments was rebuilt for every week).
6. `.gitignore` also excludes `.next-*/` (separate build folders used for measuring).

Checked after the changes: 94 tests pass, `tsc` clean (including unused imports), 14 pages open without error as the three roles.

## 4. How to run it fast

- **For a demo, use the production build**: `npm run prod` (builds for one to two minutes, then every page answers in under 0.2 s). Next runs: `npm run start` if nothing changed.
- **While developing**, `npm run dev` is fine, but restart it from time to time, and open a page once to compile it before showing it.
- To measure a page: `curl -s -o /dev/null -w "%{time_total}\n" -b "ce_user=lead1" http://localhost:3100/leadership/forecast` (run it twice: the first call can include a compile).

## 4b. The planning page (measured in a browser, 400 people)

Measured with Playwright (script kept outside the repo), on the dev server (Turbopack) and on a production build, as Leadership, 1440 px wide:

| | Dev server | Production build |
|---|---|---|
| Server answer (first byte) | 690 ms | 120 ms |
| Page ready (DOM loaded) | 960 ms | 260 ms |
| Typing in the search | 120 ms | 30 ms |
| Scrolling down, slowest frames | 120 ms (jerky) | 25 ms (smooth) |
| Scrolling sideways, slowest frames | 90 ms | 17 ms (smooth) |
| Zoom days / weeks / months / quarters | 100 to 290 ms | 80 to 140 ms |
| Change group, colours or filter | 100 to 180 ms | 70 ms |
| Elements in the page | about 800 (only visible rows are drawn) | same |

Conclusion: the page itself is not slow. Only the visible rows are drawn (19 of 400 people), the page weighs 60 KB, and every action answers in under 150 ms in production. What feels slow comes from the dev server (React in debug mode, pages compiled on the first visit), and in the past from the old webpack dev server, which also caused the `ChunkLoadError` seen on this page. Nothing was changed in the code for this page; the 8 planning objectives still pass.

## 5. What is left, in order of value

1. **Forecast and the alerts are computed on the first visit after any data change** (0.2 to 0.3 s each). If data changes often, compute in the background after a write instead of on the next visit.
2. **The Shell computes the alert counter on every page.** Cheap now (12 ms warm), but it is a cost on every request; a count kept in memory and refreshed on writes would remove it.
3. **Staffing and revenue views take about 0.1 s each** and do the same work for every filter change. Memoising by (period, dimension, filters) per snapshot would make repeat visits instant.
4. **The `/connectors` page reads the whole index status** (45 ms) on every visit; it could be cached until the next sync.
5. **A real database and several instances** change the picture: the caches live in the memory of one process (see the security review, point 21).
6. **Real Mistral calls are slower than anything above** (seconds per chat turn, see doc 10, section 3c). Showing the answer as it is written (streaming) would make the chat feel fast; it is not built.
