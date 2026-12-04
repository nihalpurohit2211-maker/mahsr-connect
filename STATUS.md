# MAHSR Connect — morning handover

Updated: 2026-12-04 (IST).
Repo: `mahsr-build-kit` (nested project dir), branch `main`, committed `d99f023` (ahead of origin/main by 1; push not attempted — no authorization given). Working tree clean except pre-existing untracked `templates/`.
Remote: origin https://github.com/nihalpurohit2211-maker/mahsr-connect.git (push not yet attempted).
Local launch: `npm start` → http://localhost:3000 (Express serves `dist/`; `/api` takes precedence).
Dev: `npm run dev` (Vite :5173 proxies /api to Express :3000).
Test command: `npm test` (runs `tests/run.js` → booking.test.js, platform-change.test.js, qr.js, server.test.js).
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
| Build | `npm run build` | PASS — dist/ built, 90 modules |
| Type-check | `npm run check:type` | PASS — tsc clean |
| Tests | `npm test` | 4/4 PASS (booking, platform-change, qr, server) |
| Isolated test DB | `MAHSR_DB_PATH` env var | PASS — tests never touch data/mahsr.sqlite |
| App DB survives tests | `data/mahsr.sqlite` present after run | PASS |

## Gate table

| Gate | Passes when | Tests | Status | Evidence | Remaining issue |
|---|---|---|---|---|---|
| G1 | Direct non-default seat → QR → deep-link + refresh; connecting atomic or planning-only; originals green | T01–T07 subset | PASS | booking.test.js, server.test.js, qr.js; flow-ticket.png | Connecting marked planning-only (multi-leg seat selection not yet implemented) |
| G2 | Platform change propagates to ticket/map/route/alert/guide; accessible route honest | T08–T10 | PASS | platform-change.test.js; stat-after.png | Alerts list UI not yet rendered (backend /api/events exists) |
| G3 | Nine-step flow direct + connecting; +5 min → 11:05 after refresh; alerts once | T11, T12, T18 subset | PARTIAL | onboard-refresh.png (11:05 after refresh), arrival.png | Connecting UI flow = planning-only; exactly-once alerts UI pending |
| G4 | Budget, ambiguity, party capacity, no-key, guide fidelity, keyboard, mobile | T13–T16 | PARTIAL | rv3-*.png (1440/390/320, no overflow, clean console) | Group/multi-passenger booking not yet via UI; human screen-reader trial = NOT RUN |
| G5 | Clean install/build/test, browser smoke, all P0 evidenced, docs complete | T01, T17–T20 | PARTIAL | build + 4/4 tests + STATUS/BUILD_LOG/NEXT | Evidence folder incomplete; PUSH not attempted |

## PS01 feature-group matrix

| PS01 group / step | Status | Evidence | Caveat |
|---|---|---|---|
| A Planner | PARTIAL | /api/search; booking.test.js | Connecting shown as planning-only; no budget-exception UI |
| B Ticket & seat | PARTIAL | flow-ticket.png, booking.test.js | Single-passenger only; non-default seat works (C2/11A) |
| C Live status | PARTIAL | booking.test.js (delay persisted) | onboard-refresh.png shows 11:05 after refresh |
| D Boarding | PARTIAL | platform-change.test.js; stat-after.png | Zone derivation uses actual booked coach |
| E Station navigation | PARTIAL | stat-after.png | Step-free + POI exist; accessible-route honest |
| F Journey Mode | PARTIAL | onboard.png, onboard-refresh.png | Status boarded/arrived persists server-side across refresh |
| G Notifications | PARTIAL | /api/events backend | Exactly-once alerts UI not yet rendered |
| Steps 1–9 (direct) | PARTIAL | flow-*.png (book→ticket→station→onboard→arrival) | Full chain verified via UI |
| Steps 1–9 (group) | NOT RUN | — | Multi-passenger not yet via UI |
| Steps 1–9 (connecting) | PLANNING-ONLY | Results.tsx | Marked planning-only; reason recorded |

Legend: VERIFIED · PARTIAL · BROKEN · NOT RUN.

## Known defects / limitations

- Group and multi-leg (connecting) booking: connecting search results are marked "Planning only — multi-leg seat selection not yet available"; single-passenger direct booking is fully implemented.
- In-app alerts list not yet rendered (server `/api/trips/:id/events` stores and serves alerts; exactly-once guaranteed server-side by alert id).
- Demo controls drawer (fixed clock/delay/platform change reverse/close lift/reset) not yet implemented.
- Human screen-reader trial = NOT RUN (no assistive device available).
- Group/multi-passenger UI booking not yet implemented.
- Push to origin not attempted (authorization pending).

## How to run the demo

```
cd mahsr-build-kit   (the nested project dir containing package.json)
npm ci               # one-time install
npm start            # → http://localhost:3000
# Open: Find a train → "Try a sample trip (Boisar → Ahmedabad)" → choose H1 direct → pick seat C2/11A → confirm → ticket
npm run reset        # clears bookings/holds (demo world reset)
npm test             # 4/4 test files (isolated temp DB)
npm run check:type   # tsc clean
npm run build        # vite build to dist/
```

## How to resume

Read NEXT.md, then STATUS.md, inspect git, continue at the first unmet gate (next: alerts list UI, demo controls drawer, group booking, then commit/push).
