# MAHSR Connect

Local-first passenger journey web application for the **Mumbai–Ahmedabad High-Speed Rail (MAHSR)** corridor (NavUtkarsh × Leo Hackathon PS1). Built with React, TypeScript, Vite, Express, and `sql.js` (pure-JS SQLite — no native build, no API keys, no paid services).

---

## Features

- **Multilingual support & corridor scope**: `EN / HI / MR / GU` UI translations paired with Web Speech TTS (`en-IN` / `hi-IN` / `mr-IN` / `gu-IN`), scoped to the PS1 Mumbai–Ahmedabad bullet-corridor (`Boisar`, `Surat`, `Ahmedabad`).

---

## Launch Steps

> **Tested environment**: Node.js `v24.18.0`, npm `11.16.0` (Windows PowerShell).

```bash
npm install
npm run check:type
npm run build
npm start
```

- **Production server**: `npm start` builds `dist/` and serves both the UI and `/api/*` from **http://localhost:3000**.
- **Development mode**: `npm run dev` runs Express (`:3000`) and Vite (`:5173`, proxying `/api` to `:3000`) on a single origin.
- **Tests**: `npm test` runs `tests/run.js` (isolated temporary DB via `MAHSR_DB_PATH` so `data/mahsr.sqlite` is preserved). `npm run qr:test` runs the independent QR decoder check.

---

## Demo Date & Scenario Reset

- **Default demo date**: `2027-01-29` (`Asia/Kolkata` / IST), starting clock `07:35`.
- **Available dates**: `2027-01-28` (H1 sold out), `2027-01-29` (default), `2027-01-30`.
- **Resetting the demo world**:
  - **UI**: Open the **Demo** drawer (collapsed at top) and click **Reset** (calls `POST /api/demo/reset` after confirmation).
  - **CLI**: Run `npm run reset` to remove `data/mahsr.sqlite` (`-wal`/`-shm`), then `npm start` to re-seed from `data/scenario.json`.

### Deployment Storage Limitations

`render.yaml` deploys as a Node web service (`npm ci && npm run build`, `npm start`). Because persistence uses a local SQLite file (`data/mahsr.sqlite` via `sql.js`), **storage on Render and similar container platforms is ephemeral**: bookings, holds, and demo state reset whenever the container restarts or redeploys unless a persistent disk is attached and `MAHSR_DB_PATH` points to it.

---

## Simulation Boundaries

All data is wholly simulated from `data/scenario.json` via `data/provider.js`:
- **Synthetic timetable & inventory**: 3 adjacent dates (`2027-01-28`..`30`), 3 stations (`B` Boisar, `S` Surat, `A` Ahmedabad), and 5 fictional services (`H1` Corridor Express, `H2` Surat Link, `H3` Ahmedabad Link, `R1` Coastal Connector, `R2` Gujarat Day Express).
- **No real payments**: The confirmation dialog displays a demo total and a mock QR encoding `https://www.youtube.com/` (`"Demo QR opens YouTube. No payment."`); **Simulate payment** completes the demo booking. The issued ticket QR encodes only the opaque demo booking reference.
- **No continuous GPS or live operator feed**: Train progress is an animated SVG marker driven by the scenario clock. Indoor position uses selected station landmarks; external cab handoff opens `https://www.rapido.bike/` with estimated fares only (never added to rail payment).

---

## API Contract

See [contracts.md](file:///C:/Users/Intel/Desktop/projects/mahsr-build-kit/mahsr-build-kit/contracts.md) for full request/response schemas, units, IST date rules, revision semantics, and `400`/`409` error contracts across `GET /api/scenario`, `/api/stations`, `/api/search`, `/api/runs/:id/seats`, `/api/trips/:id`, `/api/trips/:id/events`, and `POST /api/holds`, `/api/bookings`, `/api/guide`, `/api/demo/events`, `/api/demo/reset`.

---

## Comparison with Existing Systems

Based on `submission.md` references:
- **DB Navigator** ([reference](https://int.bahn.de/en/booking-information/db-navigator)) documents coach sequences, journey notifications, and alternative travel options.
- **Google Maps** ([reference](https://support.google.com/maps/answer/6396990?hl=en)) documents accessible public-transport routing.
- **MAHSR Connect** demonstrates a unified, single-trip state loop in the MAHSR scenario: contextual door-to-door planning, atomic segment inventory, booked coach/seat, step-free station wayfinding (recomputing Platform 1 Zone D → Platform 2 Zone B on platform change), and scripted journey alerts all update from one persisted trip revision.

---

## PS1 A–G Implementation Checklist

| Group | PS1 Requirement | Status | Observed Implementation |
|---|---|---|---|
| **A** | Journey Planner | Implemented | Direct & 1-change Surat routes (`H1`–`H3`, `R1`–`R2`), 12-min interchange, soft/strict budget (`rail`/`door`), fastest/cheapest/effort sort, first/last-mile feeders, rule-based `HelpMePlan`. |
| **B** | Ticket & Seat Booking | Implemented | Per-segment seat availability (`/api/runs/:id/seats`), atomic SQLite holds (10-min TTL), idempotent confirmation, simulated payment dialog, independent QR ticket (`Ticket.tsx`). |
| **C** | Live Train Status | Implemented | Simulated scenario clock, SVG route progress (`RouteMap.tsx`), current section, next stop, ETA, and `+5` min delay persistence. |
| **D** | Platform & Boarding | Implemented | Coach-to-zone mapping from `formation` and `platformZoneOrder` (`StationBoarding.tsx`), platform change 1→2 shifting `C2` from Zone `D` to `B`, boarding open/close window. |
| **E** | Station Navigation | Implemented | Dijkstra shortest-path station graph (`East entrance → Security → Lift/Stairs → Gate → Zone → Coach → Seat`), step-free toggle, lift-closed assistance fallback, POI nodes. |
| **F** | Journey Mode | Implemented | Explicit `board` transition (`Onboard.tsx`), live section/ETA, arrival guidance to `Exit 2, Bay B` (`Arrival.tsx`), onward bus/cab handoff, planning-only disruption alternatives. |
| **G** | Smart Notifications | Implemented | Scripted `Next event` progression (`08:00` reminder, `08:05` boarding, `08:10` platform change, `10:55` approaching, `11:05` arrival) deduplicated by `eventId` and `revision` (`Alerts.tsx`). |

---

## Verification & Measured Demo Proof (Placeholder)

> *To be populated after Phase 2 E2E browser verification.*

- **Type-check (`npm run check:type`)**: _Pending Phase 2 final run_
- **Production build (`npm run build`)**: _Pending Phase 2 final run_
- **Automated tests (`npm test`)**: _Pending Phase 2 final run_
- **Browser journeys (`390×844`, `1440×900`, `320px`)**: _Pending Phase 2 verification_
- **Measured demo rehearsal time / wrong-zone observations**: _Pending Phase 2 rehearsal_
