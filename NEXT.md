# MAHSR Connect — next actions

Resume point: core P0 booking + lifecycle verified end-to-end via UI; all 4 test files pass; type-check + build clean; responsive clean at 1440/390/320. Next: polish + commit.

Remaining (in priority order):
1. Alerts list exactly-once UI: render `/api/trips/:id/events` on MyTrip/Ticket/Onboard so platform-change/delay/destination alerts show in-app (server already stores + serves them with unique alert ids). Placeholder: backend done, frontend not yet rendered.
2. Demo controls drawer: fixed clock, delay, platform change, reverse formation, close lift, advance to boarding/arrival, reset sample — demo mode only, labelled "Demo controls".
3. Group/multi-passenger UI booking (T04) — hold N adjacent seats across party.
4. Connecting journey booking (per-leg seat selection) OR keep marked planning-only with reason (acceptable per GOAL).
5. Human screen-reader trial = NOT RUN (record if performed).
6. Commit all changes (see git status below). Push to origin only if authorized.

Git state (as of last check): branch `main`, HEAD `1a8a8f7`. Working tree has uncommitted changes:
- Modified: server.js, client/src/App.tsx, Review.tsx, Ticket.tsx, MyTrip.tsx, StationBoarding.tsx, Onboard.tsx, Arrival.tsx, Guide.tsx, Results.tsx, index.css, package.json
- New: client/tsconfig.json, client/src/qrcode.d.ts, tests/booking.test.js, prd.md, plan.md, acceptance.md, GOAL.md, STATUS.md, BUILD_LOG.md, NEXT.md, evidence/ (screenshots + server.log)
- Untracked (pre-existing): templates/

Commit command (run in repo root `mahsr-build-kit`):
  git add -A && git commit -m "..."

Do NOT force-push, do not change credentials, do not touch production data. Push only if authorized; if push fails, keep local commits and log why.

How to run the demo:
  cd mahsr-build-kit
  npm ci          # one-time
  npm start       # http://localhost:3000
  npm test        # 4/4 (isolated temp DB)
  npm run check:type
  npm run build
  npm run reset   # clears bookings/holds
