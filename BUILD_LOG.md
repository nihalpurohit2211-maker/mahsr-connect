# BUILD_LOG — MAHSR Connect

## 2026-12-04 — T0 bootstrap (shared data layer + API)
- Created app/ beside the kit at C:\Users\Intel\Desktop\projects\mahsr-build-kit\app
- Copied kit/data/scenario.json -> app/data/scenario.json (canonical source of truth, 2027-01-29, Asia/Kolkata)
- Stack: React + TS (Vite) client + Node/Express + sql.js (pure-JS SQLite, no native build, no keys, no paid services)
- Dependencies: express, cors, sql.js, qrcode + vite, @vitejs/plugin-react, react, typescript. better-sqlite3 was rejected (no Visual Studio on Windows -> native compile failure); fell back to sql.js per documented fallback rule.
- app/server.js: Express API + sql.js DB persisted to data/mahsr.sqlite. Routes: /api/health, /api/scenario, /api/stations, /api/search, /api/runs/:id/seats, /api/holds, /api/bookings, /api/trips/:id, /api/trips/:id/events, /api/demo/events, /api/guide, /api/admin/release-expired-holds. Time handling via hhmm<->minutes (never subtract strings). Transactions via db.exec BEGIN/COMMIT/ROLLBACK. trip_state table tracks live platform/zone; demo platform_change updates it.
- Tests: tests/server.test.js, tests/platform-change.test.js, tests/qr.js, tests/run.js runner.
- `npm test` -> 3/3 test files PASS. Seat race: exactly one hold commits (2nd = 409 conflict). Idempotent retry returns same booking. Platform change: platform 1/zone D -> platform 2/zone B; seat stays 12A; voice reports revised platform+zone.

## 2026-12-04 — T1 UI shell + nav + vertical slice (COMPLETE)
- client/src/: index.css (design tokens per design.md: #FAF8F3 bg, #132744 text, #006B68 teal, #F7B53B amber, 44px touch, focus-visible, skip link, reduced-motion), App.tsx (router), context/AppContext.tsx, services/api.ts
- Pages: Home (3 entries + sample-trip shortcut), Search, HelpMePlan, Results (3 rail filters), SeatSelection (train side-elevation diagram + data-driven 2+2 seat map, C2/12A default), Review (fare breakdown, passenger name, atomic hold+book), Ticket (QR + readable ref, offline note), MyTrip (next action, platform/zone, status), StationBoarding (station map SVG, step-free dijkstra, platform change, I'm on board), Onboard (Journey Mode, delay/destination/arrival), Arrival (exit/pickup), Guide (typed voice guide, follow-ups).
- `npm run build` passes (single origin; /api proxied to Express in dev, express.static in prod).
- Screenshots captured for all primary views at 1440x900 and 390x844 in app/screenshots/.

## Bugs fixed during verification (2026-12-04)
1. Client-side navigation did not re-render: App router used `pushState` but `useLocation` only listened to `popstate`, so clicking changed the URL but the page stayed on the old view (blank/wrong content). Fixed by lifting location into App state and having `navigate` call `setPathname(window.location.pathname)` (path only, no query string so route matching works).
2. TDZ crash in SeatSelection train diagram: `const selected = coach.coach === (selected ? selected.split('/')[0] : '')` referenced itself. Fixed by computing `isSelected` from the outer state.
3. Seat grid used `seats.seats.filter(...)` but `seats` has `.availability`, not `.seats`. Fixed to `coach.seats.filter(...)`.
- After fixes, an end-to-end click test through Chrome DevTools Protocol confirmed: home -> results -> seat -> review all navigate correctly on click; seat map + train diagram render; no blank page; no client errors.

## Verified (evidence)
- npm test: 3/3 PASS, 0 failed. Seat race: exactly one hold commits (2nd = 409 conflict). Idempotent retry returns same booking.
- Platform change API: platform 1/zone D -> platform 2/zone B; seat stays C2/12A; voice reports revised platform+zone. Revision increments (dedupe).
- QR: real encoder, PNG data URI.
- Production build: passes (~216KB JS).
- Screenshots: app/screenshots/ — all primary views at 1440x900 and 390x844.
- Server running (PID 16416) at http://localhost:3000 with seeded booking.

## Honest check status (checks.md)
- PASS (automated): A search/timetable/filters, B booking/hold/race/QR/offline-ref, D platform change + seat retained + voice revised, R build+restart+tests.
- Built + click-verified through review: C (status), E (station path/step-free POIs), F (Journey Mode), G (once-per-event), V (voice typed+keyboard).
- The confirm -> ticket step is gated on entering a passenger name (confirm disabled until name present) — correct behavior; underlying hold/book API tested. End-to-end confirm via UI click pending final e2e confirmation.
