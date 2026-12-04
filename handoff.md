# MAHSR Connect · Session Handoff

## 1. Context
- **Repo**: `C:\Users\Intel\Desktop\projects\mahsr-build-kit\mahsr-build-kit`
- **Remote**: `https://github.com/nihalpurohit2211-maker/mahsr-connect.git`
- **Active Branch**: `feat/mahsr-demo` at `7e608a19b5f0768b8f14cd70bc1bebf199539a1d` (pushed to `origin/feat/mahsr-demo`)
- **`main` Branch / Render**: `main` is still at `2b465e5` (deployed on Render at `https://mahsr-connect-8q41.onrender.com`) because `../tonight/production.md` restricts automatic `main` pushes.
- **Spec Files**: `../tonight/production.md`, `../tonight/design.md`, `../tonight/demo.json`

## 2. Multi-Agent Execution Model (Use in Next Session)
- Act as **lead orchestrator**: keep coordination, shared contracts, verification, and Git operations in the main session.
- **Maximize parallel subagents** with **exclusive file ownership** (no two agents edit the same file):
  - Backend/Data (`server.js`, `data/provider.js`, `data/scenario.json`, `tests/*.js`)
  - Frontend Core/Design (`client/src/types/api.ts`, `services/api.ts`, `context/AppContext.tsx`, `components/*.tsx`, `index.css`)
  - Frontend Pages (split cleanly across `Search`/`Results`/`HelpMePlan`/`Guide`, `SeatSelection`/`Review`/`Ticket`, and `MyTrip`/`StationBoarding`/`Onboard`/`Arrival`)
  - Independent **Code & Accessibility Reviewer** (read-only)
  - **Browser E2E & Visual Verification Engineer** (headless Chrome CDP script at `1440x900`, `390x844`, `320x568`)
- Use fresh subagents when context grows; minimize conversational output and log progress in `../tonight/production.md`.

## 3. What Is Done & Verified
- **Phase 1 (Backend & Data)**: Merged `tonight/demo.json` into `data/scenario.json` behind `data/provider.js`; 3-date (`2027-01-28/29/30`) deterministic seat seeding (`H1`: `0`/`8`/`14` seats); clock/transfer/sold-out/budget filtering, sorting (`cheapest`/`fastest`/`effort`), door totals, active-hold seat checks, atomic multi-leg holds/bookings (`409` + `idempotencyKey`), SQLite `demo_state`, Dijkstra `stationRoute` (step-free + lift-closed assistance), `+5 min` delay recalculating `11:06` missed bus -> `11:26` (`11:51` home ETA), `next_event`, `POST /api/demo/reset`, rule-based `POST /api/guide`.
- **Phase 2 (Frontend, Design System & A11y)**: Copied `tonight/art/*.png` to `client/public/art/`; implemented `design.md` tokens (`#FAF8F3`, `#132744`, `#00665F`, `#F7B53B`), 44px touch targets, `aria-current="page"`, focus management on route/dialog/drawer, mobile bottom nav, `DemoControls`, `Alerts`, `RouteMap` (animated sample dot, stop jump/pause, explicit-request device dot + landmark fallback), and all passenger screens.
- **Docs**: Updated `contracts.md` and `README.md`.
- **Checks Passed**:
  - `npm run check:type`: passed (exit 0)
  - `npm run build`: passed (`dist/` built)
  - `npm test` (temp `MAHSR_DB_PATH`): `6/6` test files passed (`booking.test.js`, `group.test.js`, `phase1.test.js`, `platform-change.test.js`, `qr.js`, `server.test.js`)
  - Headless Chrome CDP E2E: `40/40` checks passed across `1440x900`, `390x844`, `320x568` (0 console/page/HTTP>=400/clipping/broken-image errors).

## 4. Pending / Next Session Actions
1. **If deploying to Render**: Explicitly approve merging `feat/mahsr-demo` -> `main`, pushing `origin/main`, and deleting `feat/mahsr-demo`.
2. **Final Verification & Polish**: Run the verification prompt below on local or Render, inspect screenshots, fix any remaining edge cases, and time the 2-minute live rehearsal.

## 5. Paste-Ready Verification Prompt for Next Session
```text
Act as lead orchestrator for MAHSR Connect in C:\Users\Intel\Desktop\projects\mahsr-build-kit\mahsr-build-kit using parallel subagents with exclusive file ownership (Backend, Frontend, Code/A11y Reviewer, Browser E2E).

Verify everything against ../tonight/production.md, ../tonight/design.md, and ../tonight/demo.json:
1. Run `npm run check:type`, `npm run build`, and isolated `npm test` (temp MAHSR_DB_PATH).
2. Verify in headless Chrome at 1440x900, 390x844, and 320x568 (0 console/network errors, 0 clipped cards):
   - Search (Boisar -> Ahmedabad, 29 Jan 2027, Bullet, Local B1, Local A2, /art/corridor.png).
   - Compare (H2+H3 ₹980/₹1,030 vs H1 ₹1,200/₹1,250, soft vs strict ₹1,000 budget, sorting, RouteMap).
   - Seats & Booking (H1 C2/12A, connecting H2->H3 Train 1 of 2 / 2 of 2, Pay ₹1,200 · Demo modal, YouTube QR vs distinct Ticket QR).
   - My Trip & Station (Next event: 08:00 reminder, 08:05 boarding, 08:10 Platform 2 · Zone B, 10 min walk · 5 min spare, Platform 1 superseded, Close lift -> assistance, Speak/Stop TTS).
   - Onboard & Arrival (+5 delay -> 11:05, missed 11:06 bus -> 11:26 / 11:51 home ETA, Exit 2 / Bay B / Rapido link).
   - 28 Jan sold-out H1 + Help me plan 29 Jan follow-up + Reset demo restoring 8 seats.
3. Report PASS/FAIL, fix any defects found, and push verified milestones.
```

## 6. Useful Local Commands
```powershell
cd C:\Users\Intel\Desktop\projects\mahsr-build-kit\mahsr-build-kit
$env:MAHSR_DB_PATH="$env:TEMP\mahsr-test.sqlite"
npm run check:type
npm run build
npm test
npm start
```
