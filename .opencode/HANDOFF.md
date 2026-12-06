# HANDOFF — live state

Updated: 2026-12-06 (C5 Release)

## Completed
- **Wave 1 Foundation (C1)**:
  - `T01`: Design shell (`AppShell.tsx`, `Navbar.tsx`, `Icon.tsx`, `assets/icons.svg`), hover/focus-expandable left rail (60px→216px overlay, pin toggle, Escape, keyboard nav, mobile drawer focus trap), approved `design.md` tokens, dark mode, reduced-motion.
  - `T02`: Backend core (`server.js`, `server/convenience.js`, `server/services-domain.js`, `tests/t02-backend.test.js`) — convenience score v1, `/api/calendar`, `/api/trips/:id/alerts/preferences`, `/api/trips/:id/share`, `/api/shared/:token`, `/api/trips/:id/alternatives`, `/api/services/catalog`, `/api/trips/:id/services`, `/api/offers/validate`, `/api/support/cases`.
  - `T03`: 5-station registry (`data/stations/*.js`: BSR, SRT, M BKC, MMCT conventional, ADI) + floor-aware Dijkstra engine (`server/stations/graphEngine.js`, `tests/stations-graph.test.js`).
  - `T04`: Deterministic voice state machine, EN/HI/MR/GU NLU, mic/TTS controller (`client/src/voice/*`, `useDictation.ts`, `tests/voice-core.test.js`).
  - `T05`: Playwright browser QA harness (`scripts/qa/run-ui.js`, `npm run test:ui`).
- **Wave 2 Features (C2–C4)**:
  - `T06`: Task-first `Home.tsx`/`Hero.tsx`, `utils/a11yProfile.ts`, full Accessible Travel profile & hard constraints in `SettingsModal.tsx`/`Settings.tsx`/`A11yControls.tsx`.
  - `T07`: `Search.tsx`, `Results.tsx` (convenience score + reasons + tabs), `HelpMePlan.tsx`, `RouteMap.tsx` (Leaflet sync + offline SVG corridor fallback).
  - `T08`: `SeatSelection.tsx`, `CoachPicker.tsx`, `Review.tsx` (offers + unchecked-default simulated insurance + explicit consent + separate payment states), `Ticket.tsx`, `ticketPdf.ts`.
  - `T09`: `StationSchematic.tsx`, `StationExplorer.tsx` (`/stations/:id`), graph-driven `StationBoarding.tsx`.
  - `T10`: Hands-free conversational booking UI in `Guide.tsx` + `guided.css`.
  - `T11`: Smart `MyTrip.tsx` (readiness checklist, disruption alternatives, `PhoneAlertsCard`, `ShareOfflineCard`), `Onboard.tsx`, `Arrival.tsx`, dark `travel.css`.
  - `T12`: `PhoneAlertsCard.tsx`, `ShareOfflineCard.tsx`, `SharedTrip.tsx` (`/shared/:token`), emoji-free `Notifications.tsx`/`NotificationsPanel.tsx`.
  - `T13`: `Services.tsx` (`/services`), `Support.tsx` (case ledger, dictation, 139/RailMadad), clean `Dashboard.tsx`/`History.tsx`/`Login.tsx`.
  - `T14`: 199-key EN/HI/MR/GU `translations.ts`, emoji-free `theme.ts`, `engagement.ts`, `EmptyState.tsx`, `BadgeCollection.tsx`, `UserAvatarMenu.tsx`.
- **Wave 3 Verification (C5)**:
  - `npm run check:type`: exit 0
  - `npm run build`: exit 0
  - `npm test`: 9/9 test files passed (0 failed)
  - `npm run qr:test`: PASS
  - `npm run test:ui`: PASS (16 routes × 3 viewports `1440x900`/`390x844`/`320x568` + golden flow + deep-link reload, 0 errors, 0 overflow, 39 screenshots in `evidence/ui/`).

## Current branch/worktrees
- `repo/` on `midnight-session-1`, clean (no lingering worker worktrees).

## Honest Limitations
- Local `sql.js` persistence is single-instance/demo-scoped (not durable multi-instance serverless storage).
- Payments, SMS alerts, insurance, meal delivery, and station schematics are clearly-labeled local simulations.
- Real microphone hardware voice input was not tested in headless CI (verified via deterministic reducer/controller unit tests and text/keyboard fallback).
