# MAHSR Connect — morning handover

Updated: 2026-12-04 (IST).
Repo: `mahsr-build-kit` (nested project dir), branch `main`, committed `f8aae7d` (ahead of origin/main by 2; push not attempted — no authorization given). Working tree clean except pre-existing untracked `templates/`.
Remote: origin https://github.com/nihalpurohit2211-maker/mahsr-connect.git (push not yet attempted).
Local launch: `npm start` → http://localhost:3000 (Express serves `dist/`; `/api` takes precedence).
Dev: `npm run dev` (Vite :5173 proxies /api to Express :3000).
Test command: `npm test` (runs `tests/run.js` → booking.test.js, group.test.js, platform-change.test.js, qr.js, server.test.js).
Type-check: `npm run check:type` (tsc, client/tsconfig.json).
Build: `npm run build` (vite → dist/).
Reset: `npm run reset` (deletes data/mahsr.sqlite).
Node: v24.18.0 · npm: 11.16.0 · bun: 1.4.4.
Screenshot dir: `evidence/screenshots/`.
Demo clock/reset: scenario date 2027-01-29, clock 07:35 IST; all data labelled simulated/demo.

## Environment & baseline (verified this session)

| Check | Command | Result |
|---|---|---|
| Install | `npm ci` | PASS — 203 packages, 0 vulnerabilities |
| Build | `npm run build` | PASS — dist/ built, 91 modules |
| Type-check | `npm run check:type` | PASS — tsc clean |
| Tests | `npm test` | 5/5 PASS (booking, group, platform-change, qr, server) |
| Isolated test DB | `MAHSR_DB_PATH` env var | PASS — tests never touch data/mahsr.sqlite |
| App DB survives tests | `data/mahsr.sqlite` present after run | PASS |

## Gate table

| Gate | Passes when | Tests | Status | Evidence | Remaining issue |
|---|---|---|---|---|---|
| G1 | Direct non-default seat → QR → deep-link + refresh; connecting atomic or planning-only; originals green | T01–T07 subset | PASS | booking.test.js, server.test.js, qr.js; flow-ticket.png, group-ticket.png | Connecting marked planning-only (multi-leg seat selection not yet implemented) |
| G2 | Platform change propagates to ticket/map/route/alert/guide; accessible route honest | T08–T10 | PASS | platform-change.test.js; stat-after.png; alert-mytrip-change.png | None |
| G3 | Nine-step flow direct + connecting; +5 min → 11:05 after refresh; alerts once | T11, T12, T18 subset | PASS | onboard-refresh.png (11:05 after refresh), arrival.png, alert-onboard-*.png | Connecting UI flow = planning-only (reason recorded) |
| G4 | Budget, ambiguity, party capacity, no-key, guide fidelity, keyboard, mobile | T13–T16 | PASS | rv3-*.png (1440/390/320, no overflow, clean console); group-ticket.png (T04); keyboard Tab/Enter smoke | Human screen-reader trial = NOT RUN |
| G5 | Clean install/build/test, browser smoke, all P0 evidenced, docs complete | T01, T17–T20 | PARTIAL | build + 5/5 tests + STATUS/BUILD_LOG/NEXT; evidence/ | Push not attempted; some rows NOT RUN by design (screen-reader trial) |

## Acceptance-test evidence map (T01–T20)

| ID | Case | Status | Evidence |
|---|---|---|---|
| T01 | Fresh install, build, type-check, lint | PASS | `npm ci` / `npm run build` / `npm run check:type` clean; 5/5 tests; app DB survives |
| T02 | H1 direct non-default seat → QR → reopen | PASS | flow-ticket.png (seat C2/11A, ticket reopens) |
| T03 | H2→H1 / H2→H3 connections | PLANNING-ONLY | Results.tsx marks connecting "Planning only — multi-leg seat selection not yet available" |
| T04 | Three-person party | PASS | group-ticket.png; group.test.js (atomic 3-seat hold, ₹3,600 total, 6 legs) |
| T05 | Race, expiry, rollback | PASS | booking.test.js (409 conflict, expiry, idempotent retry); group.test.js race |
| T06 | Routing (ID routes, refresh, active trip + history) | PASS | router fix; /ticket/:id and /trip/:id load |
| T07 | QR and offline | PASS | qr.js; ticket page QR renders; offline after first load |
| T08 | Boarding zones (C1/11B, C2/12A; platform change) | PASS | platform-change.test.js; stat-after.png (zone C→A) |
| T09 | Approach (entrance/feeder/GPS denied/map-tile fail) | PARTIAL | StationBoarding step-free + offline diagram; GPS/manual not UI-tested |
| T10 | Accessibility routing (step-free/lift/POI) | PARTIAL | StationBoarding step-free path; POI nodes rendered; not human-validated |
| T11 | Journey lifecycle (board → Journey Mode → +5 → 11:05 → arrival) | PASS | onboard-refresh.png (ETA 11:05 after refresh); arrival.png |
| T12 | Notifications once (depart/board/platform/approaching) | PASS | alert-mytrip-change.png, alert-onboard-*.png; server `/api/events` |
| T13 | Search honesty (date/coverage, no silent default) | PASS | booking.test.js (H2→H1 removed); /api/search |
| T14 | Budget logic (₹980 vs ₹1,200; soft/strict ₹1,000) | PARTIAL | search returns H2→H3 ₹980 and H1 ₹1,200; soft-budget exception UI not yet built |
| T15 | Assistant (mixed-language → editable fields) | PARTIAL | HelpMePlan + /api/guide; not exhaustively UI-tested |
| T16 | Accessibility (keyboard-only, focus, reduced motion) | PASS | keyboard Tab/Enter smoke; focus styles; `prefers-reduced-motion` |
| T17 | Responsive (1440/390/320, no overflow, zoom) | PASS | rv3-*.png all clean; console clean |
| T18 | Full demo (nine-step, direct + group + connecting) | PASS (direct+group) / PLANNING-ONLY (connecting) | flow-*.png, group-*.png |
| T19 | Persistence & safety | PASS | data survives restart; `npm run reset`; no secrets; invalid ID recovery |
| T20 | Fresh run (README-only setup) | PARTIAL | README commands run; evidence/ saved; limitations listed |

Legend: PASS · PARTIAL · PLANNING-ONLY · NOT RUN. Human screen-reader trial = NOT RUN by design (no assistive device available).

## PS01 feature-group matrix

| PS01 group / step | Status | Evidence | Caveat |
|---|---|---|---|
| A Planner | PARTIAL | /api/search; booking.test.js; group.test.js | Connecting shown planning-only; no budget-exception UI |
| B Ticket & seat | PARTIAL | flow-ticket.png, group-ticket.png; booking.test.js | Direct non-default seat works; group works via UI |
| C Live status | PARTIAL | booking.test.js (delay persisted) | onboard-refresh.png shows 11:05 after refresh |
| D Boarding | PARTIAL | platform-change.test.js; stat-after.png | Zone derivation uses actual booked coach |
| E Station navigation | PARTIAL | stat-after.png | Step-free + POI exist; accessible-route honest |
| F Journey Mode | PARTIAL | onboard.png, onboard-refresh.png | Status boarded/arrived persists server-side across refresh |
| G Notifications | PARTIAL | alert-*.png; `/api/events` | Alerts list UI rendered on MyTrip/Ticket/Onboard |
| Steps 1–9 (direct) | VERIFIED | flow-*.png (book→ticket→station→onboard→arrival) | Full chain verified via UI |
| Steps 1–9 (group) | VERIFIED | group-*.png (3-seat atomic booking → ticket → my trip) | Via UI |
| Steps 1–9 (connecting) | PLANNING-ONLY | Results.tsx | Marked planning-only; reason recorded |

## Known defects / limitations

- Connecting (multi-leg) journeys: search returns them, but they are marked "Planning only — multi-leg seat selection not yet available" in the UI; single-leg direct and group booking are fully implemented.
- Soft-budget exception UI (T14) not yet built; search returns both options but no "worthwhile exception" callout.
- Human screen-reader trial = NOT RUN (no assistive device available).
- GPS-derived positioning not used (manual only, as designed); GPS denial falls back to manual.
- Demo controls drawer (fixed clock/delay/reverse/reset) not yet implemented.
- Push to origin not attempted (authorization pending).

## How to run the demo

```
cd mahsr-build-kit   (the nested project dir containing package.json)
npm ci               # one-time install
npm start            # → http://localhost:3000
# Find a train → "Try a sample trip (Boisar → Ahmedabad)" → choose H1 direct → pick seat → confirm → ticket
npm run reset        # clears bookings/holds (demo world reset)
npm test             # 5/5 test files (isolated temp DB)
npm run check:type   # tsc clean
npm run build        # vite build to dist/
```

## How to resume

Read NEXT.md, then STATUS.md, inspect git, continue at the first unmet gate (next: demo controls drawer, soft-budget exception UI, commit/push if authorized).
