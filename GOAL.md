# MAHSR Connect — goal prompt

Use this as the goal (e.g. Claude Code `/goal`) or append it to the start prompt. Two sizes are provided.

---

## Short goal (paste-ready, fits tight limits)

Make MAHSR Connect a complete, polished, reproducible simulated bullet-train passenger prototype in the existing repo, per prd.md, plan.md and acceptance.md. Done only when all P0 tests in acceptance.md (T01–T20) have recorded PASS evidence from the normal browser/UI: a non-default-seat booking (direct, group, connecting) flows through QR, station/coach/seat navigation, platform change, Journey Mode, +5 min delay (ETA 11:05 after refresh), exactly-once alerts and arrival, with no horizontal overflow at 1440/390/320 and a keyboard-only path. Keep STATUS.md, BUILD_LOG.md and NEXT.md current; commit at the five gates; never weaken tests or label sample data as live. If a real limit blocks progress, report what is unverified and leave restart steps.

---

## Full goal

Make **MAHSR Connect** a complete, polished, reproducible high-speed-rail passenger prototype in the existing repository, following `prd.md`, `plan.md` and `acceptance.md`.

**Done means:**
1. All P0 requirements in `prd.md` are implemented and every P0 test in `acceptance.md` (T01–T20) has a recorded **PASS** with command, date, commit, seed and evidence, run through the normal browser/UI or real API (no diagnostic interception). Anything not run is marked NOT RUN.
2. One real demo booking with a **non-default seat** carries through QR (independently decoded), station → coach → seat navigation, platform-change guidance (C1/11B vs C2/12A), Journey Mode, a simulated H1 +5 min delay (ETA 11:05, also after refresh), exactly-once alerts, and a correct arrival and history. The same flow also passes for a three-person group and a connecting (H2) trip, or the connection is explicitly marked planning-only with the reason recorded.
3. The audit's broken paths are fixed with regression tests: direct seat crash, connecting-leg destination, ID routing, active-trip recovery, per-leg group booking, leg/segment grouping, hardcoded coach, delay crash, mobile overflow.
4. The app shows a responsive, accessible, map-first premium UI with train → coach → seat drilldown, voice/typed guidance that never invents trip facts, and robust loading/empty/error/offline/permission fallbacks. No horizontal overflow at 1440 / 390 / 320; keyboard-only journey works; reduced motion respected.
5. Backend integrity: transactional atomic group/multi-leg booking, holds, idempotency, server fare, compatible migrations, isolated test DB, no secrets, works with no API key.
6. Handoff quality: README runs from a fresh checkout; `STATUS.md`, `BUILD_LOG.md`, `NEXT.md` and an evidence folder are current; known limits and unfinished P1/P2 items are labelled.

**Method:** work through the five checkpoints in `plan.md`; protect data and existing tests; commit and push only when permitted; continue on independent tasks when blocked and revisit failures; expand P1/P2 only after P0 passes. Aim for about ten hours of useful work where the session allows (not guaranteed uninterrupted).

**Stop when** the acceptance gates are proven, or a genuine host/permission/dependency limit prevents progress. Then report remaining failures, unverified areas and exact next steps.

**Never:** weaken a test, mark NOT RUN as PASS, certify a diagnostic bypass, imply real railway integration, or present sample data as official or live.
