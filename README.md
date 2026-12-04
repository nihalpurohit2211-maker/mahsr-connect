# MAHSR Connect

Local passenger journey web app built from the MAHSR build kit. Works offline with no API keys and no paid services. All data is local and simulated (see `data/scenario.json`).

## Runtime (tested)
- Node.js v24.18.0, npm 11.16.0
- OS: Windows (PowerShell)

## Install
```
cd app
npm install
```
(Installs Express, sql.js [pure-JS SQLite — no native build], qrcode, Vite, React, TypeScript.)

## One local start command
```
npm start
```
Runs the production build and starts the server at **http://localhost:3000**. Open that URL in a browser.

## Dev mode (client + server on one origin)
```
npm run dev
```
Vite on http://localhost:5173 proxies `/api` to the Express server on :3000. Single browser origin.

## Demo start / reset
- Start: `npm start` → http://localhost:3000
- Try a sample trip: click **“Try a sample trip (Boisar → Ahmedabad)”** on the home page (no account wall).
- Reset the isolated demo world (clears bookings/holds): `npm run reset`, then `npm start`.

## Nine-step demo journey (sample trip)
1. **Find a train** — home → “Try a sample trip” (Boisar → Ahmedabad, Bullet only, 29 Jan 2027).
2. **Select a service** — results show H1 08:30→11:00 (150 min, ₹1,200/person); choose H1.
3. **Book a seat** — SeatSelection defaults to Coach C2 / Seat 12A (window); tap Continue.
4. **Confirm** — Review: enter passenger name, confirm booking. Seat held 10 min; atomic hold means exactly one session wins a seat race.
5. **Open QR ticket** — Ticket page shows QR encoding the opaque booking reference, readable ref + seat; works offline after first load.
6. **Navigate station** — My Trip → “Go to station & boarding”; map shows Platform 1, Coach C2 in Zone D, seat 12A; step-free toggle available.
7. **Platform change** — trigger “Simulate platform change” → Platform 2, Coach C2 now Zone B; My Trip, map and Voice guide (“Which platform?”) all report revised zone; ticket retains seat 12A.
8. **Board / Journey Mode** — “I’m on board” → Journey Mode (next stop, ETA, coach/seat; persists on refresh).
9. **Live updates & arrival** — demo +5 min delay, destination approaching, then Arrive → Arrival shows Exit 2 / Pickup Bay B.

## Tests
```
npm test
```
Runs `tests/run.js`: server tests (search, seats, seat-race, idempotent retry, trip snapshot, events, voice guide), platform-change tests (platform 1/zone D → platform 2/zone B, seat keeps 12A, voice revised), and the QR encoder test.
```
npm run qr:test
```
QR encoder test only.

## Production build
```
npm run build
```
Outputs to `app/dist`, served by `npm start` through a single origin (`/api` routes take precedence).

## Key-free fallback
No accounts, API keys, paid services, or external publishing. `better-sqlite3` was rejected (native compile needs Visual Studio on Windows); fell back to `sql.js` (pure-JS SQLite via WASM). Speech recognition is optional — the voice guide works with typed input and keyboard only.

## Optional live setup
See `integrations.md` in the kit for optional live operator/provider connections (read-only contract, no credentials supplied). Not required for the sample journey.

## Data
Canonical source of truth: `data/scenario.json` (date 2027-01-29, Asia/Kolkata, stations Boisar/Surat/Ahmedabad, services H1/H2/H3/R1/R2).

## Logs and status
`BUILD_LOG.md` and `STATUS.md` are kept in the app root after each integrated task.
