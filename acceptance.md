# MAHSR Connect — Acceptance Matrix and Evidence Contract

**Version 2.0 · 4 December 2026**
Record every row as **PASS / FAIL / NOT RUN** with command, date/time, commit, scenario seed and evidence path. Copy this table into `STATUS.md` and keep it current. A row is PASS only if the check ran against the **normal UI or real API** (no diagnostic interception) and the evidence exists.

> The three original green unit tests are **not** proof of browser success (they build reservations directly and skip the click path).

## 1. Required tests

| ID | Case | Expected result | Status | Evidence |
|---|---|---|---|---|
| T01 | Fresh install, build, type-check, lint (if configured) | Clean; all original tests retained; isolated test DB; app DB survives test run | | |
| T02 | H1 direct 08:30: multiple coaches, occupied default seat, pick a non-default seat → QR → reopen | No runtime crash; correct coach seats render; Continue disabled until valid | | |
| T03 | H2→H1 and H2→H3 connections | Real per-leg endpoints, all passenger legs assigned, correct total and final destination (or explicitly planning-only) | | |
| T04 | Three-person party | Adjacent suggestion, full coverage, server total, no partial booking | | |
| T05 | Race, expiry, rollback | Two sessions race one seat → only one confirms; idempotent retry; expired hold released; one-leg failure rolls everything back; late-segment and non-overlapping intervals allowed | | |
| T06 | Routing | Direct links for all ID routes; refresh/back/forward; active trip + history; invalid ID recovery | | |
| T07 | QR and offline | QR independently decoded to the correct booking + final destination; offline copy with last-updated label | | |
| T08 | Boarding zones | C1/11B and C2/12A; platform change recomputes zone/door/route/pass/alert/guide with seat unchanged; unknown formation shown as unconfirmed | | |
| T09 | Approach | Entrance choice changes leave-by; feeder timing; GPS denied → manual; map-tile failure → offline diagram | | |
| T10 | Accessibility routing | Step-free path; lift closed → detour or "get help"; facility directions; no impossible step-free claim | | |
| T11 | Journey lifecycle | Board → Journey Mode → H1 +5 → ETA 11:05 → arrival correct; stage persists across refresh and server restart; transfer risk correct | | |
| T12 | Notifications | Departs-in-30, proceed-to-platform, platform-change, approaching-destination; once only after refresh/replay; denied permission → in-app fallback | | |
| T13 | Search honesty | Date/range or explicit coverage; reverse or unknown town never silently defaults; intermediate stops; filters; whole-party inventory | | |
| T14 | Budget logic | ₹980 transfer vs ₹1,200 direct; soft ₹1,000 shows the exception with stated basis and 75 min saved; strict ₹1,000 excludes; time/effort sorting; hard access constraints | | |
| T15 | Assistant | Typed mixed-language input → editable fields; guide follow-up uses real trip facts; repeat/stop; no-key operation; mic-denied fallback | | |
| T16 | Accessibility | Keyboard-only full flow; accessible seat labels; live announcements; focus; reduced motion; **human screen-reader trial = NOT RUN unless performed** | | |
| T17 | Responsive | 1440, 390 and 320 px: no horizontal overflow, QR visible, long names, 200% zoom, console clean, network clean, screenshots saved | | |
| T18 | Full demo | Nine-step flow in a normal browser: direct, group and connecting, clean seed, with platform and delay events | | |
| T19 | Persistence & safety | Data survives restart; safe demo reset; no secrets leaked; invalid request and stale-revision handling | | |
| T20 | Fresh run | README-only setup works; evidence saved; no unverified "live" claim; limitations and unfinished items listed | | |

## 2. Gate checklist

| Gate | Passes when | Tests |
|---|---|---|
| G1 | Direct non-default seat → QR → deep-link + refresh; connecting atomic or planning-only; originals green | T01–T07 (subset) |
| G2 | Platform change propagates to ticket/map/route/alert/guide; accessible route honest | T08–T10 |
| G3 | Nine-step flow direct + connecting; +5 min → 11:05 after refresh; alerts once | T11, T12, T18 (subset) |
| G4 | Budget, ambiguity, party capacity, no-key, guide fidelity, keyboard, mobile | T13–T16 |
| G5 | Clean install/build/test, browser smoke, all P0 evidenced, docs complete | T01, T17–T20 |

## 3. Feature-group matrix (STATUS.md template)

| PS01 group / step | Status | Evidence | Caveat |
|---|---|---|---|
| A Planner | | | |
| B Ticket & seat | | | |
| C Live status | | | |
| D Boarding | | | |
| E Station navigation | | | |
| F Journey Mode | | | |
| G Notifications | | | |
| Steps 1–9 (direct) | | | |
| Steps 1–9 (group) | | | |
| Steps 1–9 (connecting) | | | |

Legend: VERIFIED · PARTIAL · BROKEN · NOT RUN.

## 4. Evidence rules

- Include: date/time, commit hash, branch, Node version, scenario seed, exact command, outcome, screenshot path, known caveat.
- Store under `evidence/` (or the repo's existing equivalent). No sensitive data, no secrets.
- Keep before/after screenshots for fixed defects.
- Separate **automated** from **human** checks. A usability trial is recorded only if actually run: sample size, task, time to locate revised zone, wrong-zone choices, observations.
- No fabricated metrics. For the PPT, verify every competitor claim and date it.
