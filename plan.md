# MAHSR Connect — Implementation Plan

**Version 2.0 · 4 December 2026**
Read `prd.md` first, then `acceptance.md`. This plan is a **living checklist**: reconcile it against the actual repository HEAD before trusting any line. Timings are a ~10-hour target, not a guarantee. Work until the gates are *proven* or a real limit is hit; do not wait out a clock, and do not invent work after verified completion.

---

## 0. Ground rules

1. **Existing repo, not greenfield.** React / Express / SQLite. Preserve existing tests, data and uncommitted changes. No resets, no force-push, no credential changes, no production data.
2. **Audit `1a8a8f7` is history, not truth.** Re-baseline at startup.
3. **Vertical slices.** Backend contract → frontend → error states → tests → browser check, together.
4. **Normal UI only.** Never certify results obtained by intercepting or bypassing errors.
5. **Never weaken a test to make it pass.** Never mark NOT RUN as PASS.
6. **No mocked "finished".** A button without working behaviour is unfinished.
7. **Simulated data is labelled.** No unsupported "live" or precision claims.
8. **Tracker files** (repo root) are updated before every major transition and after every checkpoint:
   - `STATUS.md`: time, HEAD, branch, node version, feature matrix (A–G + nine steps) as VERIFIED / PARTIAL / BROKEN / NOT RUN, commands + results, risks.
   - `BUILD_LOG.md`: timestamped entries: what changed, commands run, outcomes, failures.
   - `NEXT.md`: branch, last green commit, uncommitted work, next runnable task, open failure + repro.

---

## 1. Critical path

```
Baseline & isolated DB
   └─► Booking backbone (seat crash, ID routes, leg model, atomic group booking)
          └─► Trip snapshot + revisions
                 ├─► Boarding / station / navigation
                 └─► Clock, delay, stage persistence, alerts
                        └─► Planner intelligence + assistant
                               └─► Polish, hardening, release
```
The booking backbone and trip snapshot block everything. Do not start visual polish on screens that cannot yet complete the flow.

---

## 2. Phases and gates

### Phase 0 — Baseline (≈ 0:00–0:30)
- [ ] `git status`, branch, log, remotes; preserve uncommitted work; create a work branch only if consistent with repo workflow.
- [ ] Inspect README, package scripts, lockfile, schema/migrations, tests, routes, API shapes, `assets/visuals/`, env examples, any earlier kit/status.
- [ ] Establish an **isolated test DB**; verify tests no longer touch the application DB (audit: legacy suite deletes it).
- [ ] Run install / build / type-check / lint / tests (record Node version and exact commands).
- [ ] Reproduce the audit failures through the **normal UI** at 1440 and 390 px; capture console and network failures and baseline screenshots.
- [ ] Verify the demo seed: stations, five services, dates/year, fares (H1 ₹1,200, H2 ₹980 …).
- [ ] Create `STATUS.md`, `BUILD_LOG.md`, `NEXT.md` and the task matrix (requirement ID → priority → test ID → status).

### Phase 1 — Booking backbone + first visual slice (≈ 0:30–2:30)
Audit items 01–06, 09, 12, 17.

| Task | Detail | Reqs / Tests |
|---|---|---|
| 1.1 | Direct seat crash: render `availability[].seats` per selected coach; handle none available; disable Continue until valid | BKG-02 · T02 |
| 1.2 | Connecting H2: fetch each boarding leg's true origin/destination; keep per-leg assignments; planning-only fallback until fixed | PLN-06, BKG-03 · T03 |
| 1.3 | ID routing: explicit named captures (not match[0]); refresh/back/forward/deep links for all five ID routes; invalid-ID recovery | BKG-09 · T06 |
| 1.4 | Active trip + history; "My Trip" resolves saved ID or shows no-trip state; guide link → `/guide`; clear on finish | PLN-01 · T06 |
| 1.5 | Canonical model: itinerary, boarding leg vs occupancy segment, passenger × leg assignment | §8 |
| 1.6 | Transactional booking: server-side intervals, group + multi-leg holds, expiry, server fare, idempotency key, atomic confirm, rollback; **compatible migrations only** | BKG-03…06 · T04, T05 |
| 1.7 | Group legs by boarding service; ticket, My Trip, Arrival use true origin/destination (not `legs[0]`) | BKG-08 · T07 |
| 1.8 | QR: opaque reference + independent decode check + readable offline copy | BKG-07, BKG-10 · T07 |
| 1.9 | Shared responsive shell + redesigned search / results / seat / review / ticket; remove fixed-width grids (target 390 px and 320 px, no overflow) | §9 · T17 |
| 1.10 | Loading / unavailable / error / retry states on every fetch | §9 |

**Gate G1 / checkpoint 1**
- H1 08:30 direct, **non-default seat** → QR → reopen by deep link and by refresh.
- H2 options have valid fetches and atomic group booking, or are explicitly planning-only.
- Simultaneous-attempt, expired hold, server fare, rollback and multi-leg destination tests pass; all original tests still pass.
- Record evidence, commit; push only if authorized.
- ⛔ Do not advance with an unexplained direct-flow failure: debug, minimize, document any hard blocker.

### Phase 2 — One booking through station and boarding (≈ 2:30–4:15)
Audit items 07, 14, 15, 13 (partial).

| Task | Detail | Reqs / Tests |
|---|---|---|
| 2.1 | Trip snapshot + revision model; selectors; reject older revisions; invalidate stale views | §8 inv. 7 |
| 2.2 | Platform / formation / coach → zone and door mapping; remove hardcoded C2 in `StationBoarding.tsx` and `defaultZoneForServiceByPlatform`; platform-change message from old → new; unknown formation → "unconfirmed" | BRD-02, BRD-03 · T08 |
| 2.3 | Station graph: multiple entrances, floors, signed labels, accessibility filters, facilities, lift closure, assistance fallback | NAV-01…04 · T10 |
| 2.4 | My Trip dashboard: one next action + deadline + pass + map | PLN-01 |
| 2.5 | Approach: leave-by, last viable feeder, earlier alternative, manual location + permissioned GPS, attributed tiles with offline fallback; provenance labels | NAV-05, NAV-06 · T09 |
| 2.6 | Reusable train → coach → seat component used by booking **and** boarding; station cutaway/floor toggle; zone strip aligned to doors | BRD-04, NAV-08 |
| 2.7 | Isolated demo drawer: platform change, lift closure, unknown formation, clock advance | JRN-08 |

**Gate G2 / checkpoint 2**
- Same non-default booking: a platform change updates ticket, map, route, notification and guide together; verify **C1/11B** and **C2/12A**; seat unchanged.
- Gate/cutoff valid; accessible route respects a closed lift; if impossible, guidance says to get help.
- Approach calculation changes with the entrance. Refresh + mobile checks pass.

### Phase 3 — Travel lifecycle and notifications (≈ 4:15–5:45)
Audit item 08, plus alerts.

| Task | Detail | Reqs / Tests |
|---|---|---|
| 3.1 | Fix `addMinutes` before-initialization crash in `Onboard.tsx`; shared service clock | JRN-03 · T11 |
| 3.2 | Stage reducer with enforced transitions, persistence, restart recovery; board only through a valid state | JRN-01, JRN-04 |
| 3.3 | Position, current leg, next stop, progress, ETA from clock + ordered revisions | JRN-02, JRN-03 |
| 3.4 | Transfer: preserve seats/destination across legs; threatened-transfer UI with alternatives, no silent rebooking | JRN-05 |
| 3.5 | Arrival: exit, pickup/taxi bay, onward leg, finish clears active, history retained | JRN-06 |
| 3.6 | Notifications: persisted event ID, revision, due time, read state; clock-driven; replay; dedup; in-app fallback; optional browser notifications | ALR-01…03 · T12 |
| 3.7 | Demo drawer: advance, delay, reset (disposable data only); stale/offline labels + manual sync | JRN-08 |

**Gate G3 / checkpoint 3**
- Normal UI completes the **nine-step flow** direct and connecting.
- H1 +5 gives **11:05** after refresh. Each alert fires exactly once; correct final destination; history present.
- End-to-end with **no interception**. If a connection is not viable, say so and prioritize fixing it.

### Phase 4 — Intelligent planning and accessible assistant (≈ 5:45–7:15)
Audit items 10, 11, 16.

| Task | Detail | Reqs / Tests |
|---|---|---|
| 4.1 | Date/range search or explicit coverage; whole-party capacity; step-free constraints; reverse direction; transfer buffers from graph | PLN-04, PLN-07 · T13 |
| 4.2 | Ranking by cost/time/effort; soft target vs strict ceiling; exception explanation | PLN-08, PLN-09 · T14 |
| 4.3 | Typed/voice planner fills the same editable form; mixed Hindi/English; ambiguity follow-ups; field confirmation | PLN-11, PLN-12 · T15 |
| 4.4 | Optional server-side LLM adapter; deterministic no-key behaviour; validate structured output | PLN-14, AST-05 |
| 4.5 | Contextual guide: real trip/revision/landmark, follow-ups, repeat/stop, speech + typed, mic-denied, uncertain-location path | AST-01…04 · T15 |
| 4.6 | Accessibility: keyboard flow, live announcements, accessible seat names, focus, reduced motion | ACC-01…04 · T16 |

**Gate G4 / checkpoint 4**
- ₹980/₹1,200 soft vs strict test; unknown date, reverse and ambiguous inputs; whole-party capacity; missing service; no-key operation.
- Guide follows the latest platform change and fabricates nothing.
- Keyboard-only full journey; mobile overflow check; automated accessibility checks run. Record the **human trial as NOT RUN** unless performed.

### Phase 5 — Polish, hardening, release (≈ 7:15–9:30)
- [ ] Audit every screen and state: hero/background assets (local, optimized, licence evidence), typography, colours, responsive nav, maps, animated drilldown, status timeline, seat legend, error / empty / permission / slow-network / offline states.
- [ ] Remove dead links, misleading demo controls, decorative fake data.
- [ ] Regression matrix (`acceptance.md`): isolated seed, restart/resume, server validation, concurrency, migration compatibility, privacy, no secrets, build, fresh-checkout smoke.
- [ ] Browser E2E at **1440, 390** and a small viewport (320); inspect screenshots, console, network, and confirm source semantics/dates, not just pixels.
- [ ] README/runbook, `.env.example` (no secrets), demo script, reset steps, known limits, provider-integration boundaries.
- [ ] Save screenshots/logs; update feature matrix and exact test counts.
- [ ] If feasible and safe: highest-value P1/P2 (explicit split seats, nearby stations, pickup share, rebooking preview, extra languages).

**Gate G5 / checkpoint 5**
- Clean install/build/test, browser smoke, every P0 supported by evidence, no unhandled runtime errors, mobile/keyboard/no-key checks, blockers and remaining P1/P2 labelled.
- Final commit/push **only** with permission and a remote.

### Final buffer (≈ 9:30–10:00)
Re-run the high-risk paths and compare with baseline. Fix the highest-impact faults, record before/after screenshots and residual limits. If interrupted, ensure `NEXT.md` holds restart steps and the last green commit.

---

## 3. Autonomous task loop

1. **Read** the actual source and `NEXT.md`; pick the highest-impact unmet dependency.
2. **Reproduce** the failure; write a failing check when feasible.
3. **Implement** the smallest coherent vertical change; preserve contracts or migrate deliberately; update tests, responsive UI and failure states.
4. **Verify**: targeted tests → real browser flow → console/network/screenshots → regression at each gate. Record command + result; distinguish PASS / FAIL / NOT RUN.
5. **On failure:** find root cause; try bounded alternatives; revert only your own known-bad change; never delete user work. If blocked externally: log blocker + safe fallback, move to an independent task, revisit.
6. **Record & commit:** update tracker files; commit coherent slices with test results; push the permitted branch periodically; no destructive Git. If push fails, keep local commits and log why.

**Recovery after a context reset, session limit or interruption:** read `NEXT.md`, `STATUS.md`, `BUILD_LOG.md`; inspect `git status`/`git log`/`git diff`; resume at the first unmet gate. Never claim work continued while the environment was stopped. Avoid endless retries.

---

## 4. Git checkpoints

| # | After | Commit message pattern |
|---|---|---|
| 1 | G1 booking backbone | `checkpoint(1): booking backbone — direct+group+connecting, QR, deep links` |
| 2 | G2 station & boarding | `checkpoint(2): snapshot, boarding zones, station graph, approach` |
| 3 | G3 lifecycle & alerts | `checkpoint(3): journey lifecycle, delay, alerts, arrival` |
| 4 | G4 planner & assistant | `checkpoint(4): planner ranking, guide, accessibility` |
| 5 | G5 release | `checkpoint(5): polish, hardening, docs, evidence` |

Never force-push. Never touch credentials or production data.

---

## 5. Requirement ↔ audit ↔ test traceability

| Audit item | Area | Reqs | Tests |
|---|---|---|---|
| 01 Direct seat crash | Booking | BKG-01/02 | T02 |
| 02 Connecting trip failure | Booking | PLN-06, BKG-03 | T03 |
| 03 Broken ID links | Routing | BKG-09 | T06 |
| 04 Active trip recovery | My Trip | PLN-01 | T06 |
| 05 Whole party + journey | Booking | BKG-03…06 | T04, T05 |
| 06 Legs vs segments | Ticket | BKG-08, BKG-07 | T07 |
| 07 Wrong directions (hardcoded C2) | Boarding | BRD-02/03 | T08 |
| 08 Delay & progression | Journey | JRN-01…04, ALR | T11, T12 |
| 09 Search layout | UI | PLN-05, PLN-10 | T17 |
| 10 Preferences change results | Planner | PLN-04, 07…09 | T13, T14 |
| 11 Assisted planning | Planner | PLN-11/12 | T15 |
| 12 Seat experience | Booking | BKG-01, BKG-11 | T16 |
| 13 Everyday dashboard | My Trip | PLN-01, JRN-08 | T18 |
| 14 Reach the station | Navigation | NAV-05/06 | T09 |
| 15 Indoor & arrival | Navigation | NAV-01…04, JRN-06 | T10 |
| 16 Voice & accessibility | Assistant | AST, ACC | T15, T16 |
| 17 Mobile & visual | UI | §9 | T17 |
| Release items | Evidence | §12 | T01, T18…T20 |

---

## 6. Definition of done

Complete when **all** hold:
- Every P0 requirement passes its test in `acceptance.md` with recorded evidence.
- The nine-step flow works in a normal browser for direct, group and connecting trips on a clean seed.
- Platform change and delay propagate to ticket, map, route, alert and guide; the guide invents nothing.
- No horizontal overflow at 1440 / 390 / 320; keyboard-only journey works.
- A fresh checkout runs from the README; tracker files are current; known limits are documented.
- Remaining P1/P2 and any unverified area are explicitly labelled.

If a genuine limit (permissions, tooling, missing assets, session) stops progress: keep the repo runnable, record exactly what is unverified, and leave `NEXT.md` restart steps.

---

## 7. After the build (separate from this handoff)

- PPT on the organizer's template: problem, solution, features, innovation, technology, impact, comparison with existing systems (verified, dated), measured prototype benefits, simulated-data disclosure.
- Optional walkthrough video, usability trial, and rehearsal for the 12-hour offline finale on 26 December 2026.
