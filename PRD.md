# MAHSR Connect — Product Requirements Document (PRD)

**Version 2.0 · 4 December 2026**
**Event:** NavUtkarsh × Leo Hackathon 2026 · Problem Statement 01 · online round, then 12-hour offline finale on 26 December 2026
**Repository:** `nihalpurohit2211-maker/mahsr-connect`
**Status:** Build-ready. Supersedes `CONTEXT.md` and the contracts in `production.md` from the earlier handoff.

---

## 0. How to read this document

**Priority tags**
- **P0**: must work, proven in a normal browser, before anything else ships.
- **P1**: expected for a premium, winning prototype; build after P0 gates pass.
- **P2**: safe extension; never at the cost of P0/P1.

**Evidence tags**
- `[PS01]` stated in the official problem statement.
- `[AUDIT]` observed in repository audit at revision `1a8a8f7` (historical, not proof of current HEAD).
- `[DECISION]` agreed by the team in ideation (`references/state.md`).
- `[PROPOSAL]` suggested direction, adjustable.

**Source-of-truth order when documents disagree**
1. Official PS01 (`references/NavUtkarsh_X_Leo_Hackathon_2026_Problem_Statements.pdf`, pp. 2–4)
2. This PRD and `acceptance.md`
3. Actual current repository code and tests (for real file paths and contracts)
4. `references/MAHSR-Audit.md` (historical defect list)
5. `references/state.md`, `references/MAHSR-Team-Brief.pdf` (ideation history; earlier "two interactive examples" status is superseded by the audit)

---

## 1. Product summary

MAHSR Connect is **one connected trip** for the Mumbai–Ahmedabad high-speed rail corridor: from the first search to the final pickup. Every map, fare, seat, boarding instruction, alert and spoken answer refers to the **same itinerary and the same latest confirmed operational state**.

> **ONE JOURNEY. ONE PLATFORM.** `[PS01]`

It is **not** a train-booking site, a chatbot, or a set of disconnected mock screens. It is a polished **simulated** prototype: sample timetable, inventory and status data, clearly labelled as such. No real railway integration, payments or live train tracking are claimed.

### Passenger journey (PS01)
Plan → Book → Navigate → Board → Travel → Arrive

### Nine-step demonstration flow (PS01)
1. Search journey → 2. Select train → 3. Book seat → 4. QR ticket → 5. Station navigation → 6. Platform / boarding → 7. Journey Mode → 8. Live updates → 9. Destination alert

---

## 2. Problem

Passengers need information at every stage: planning, booking, station navigation, boarding, live updates. Today these live in separate services, so a premium journey feels disjointed. `[PS01]`

Specific failure moments this product targets:
- Booking says one thing, the station says another (platform/coach changes do not reach the ticket).
- Arriving at the station and not knowing which entrance, which door, which zone.
- Groups and multi-leg trips with scattered seat assignments.
- Delays that never update the transfer or arrival information.
- Uncertain travellers who do not know which route/date/budget trade-off to pick.

## 3. Goals and non-goals

### Goals
- G1. A working, demonstrable core flow covering all seven PS01 feature groups (A–G) and the nine-step journey.
- G2. **One shared state**: a platform change, delay or seat assignment is reflected on every screen, alert and guide answer at once.
- G3. Reliable **group** and **multi-leg** booking with server-authoritative fares and atomic confirmation.
- G4. A premium, responsive, accessible interface (desktop 1440, mobile 390/320) with a map-first layout.
- G5. A reproducible local demo and honest evidence for judges (tests, screenshots, measured prototype behaviour).

### Non-goals
- Real ticket sales, payment, refunds or IRCTC/rail-operator integration.
- Real live train tracking, true indoor positioning or verified physical station geometry.
- A general railway reservation product (regular rail, buses, flights are supporting connections only).
- PPT and video (separate later deliverables; not part of the coding handoff).
- Official logos, unverified Street View, copyrighted imagery.

## 4. Users and scenarios

| Persona | Need | Key scenario |
|---|---|---|
| **Decisive commuter** | Fast search, seat, ticket | Boisar → Ahmedabad direct 08:30, pick a non-default seat, QR |
| **Uncertain planner** | Help deciding date/route/budget | "वसई to Banaras in January" → editable form, clarifying questions |
| **Group / family** | Whole party seated, fair total | 3 passengers, adjacent seats, one atomic booking |
| **Accessibility traveller** | Step-free path, honest limits | Lift closed → detour or "get staff help" |
| **First-time boarder** | Which entrance, platform, coach door | Platform changes C1/11B → C2/12A, same seat, new zone |
| **Hackathon judge** | See the whole flow work fast | Repeatable seeded scenario, demo drawer, clean reset |

## 5. Scope map: PS01 groups

| Group | PS01 requirement | PRD area | Priority |
|---|---|---|---|
| A. Journey Planner | Timetable, source→destination, intermediate stations, departure/arrival, duration | §7.1 | P0 |
| B. Ticket & Seat Booking | Passengers, fare, coach, interactive seat map, confirmation, QR | §7.2 | P0 |
| C. Live Train Status | Location, status, next station, ETA, delay | §7.5 | P0 |
| D. Platform & Boarding | Platform, boarding time/status, gate, platform-change alerts, coach | §7.3 | P0 |
| E. Station Navigation | Entry → Security → Platform → Coach → Seat; parking/taxi; facilities; accessibility | §7.4 | P0 |
| F. Journey Mode | After boarding: position, next station, ETA, destination, coach, seat | §7.5 | P0 |
| G. Smart Notifications | 30-min reminder, proceed to platform, platform change, approaching destination | §7.6 | P0 |
| Innovation | AI assistant, voice, multilingual, smart navigation, predictive alerts, accessibility | §7.7, §7.8 | P1/P2 |

---

## 6. Canonical demo world

One shared seed. All screens read from it. **Never** let a mockup contradict it.

| Item | Value | Note |
|---|---|---|
| Corridor | Mumbai–Ahmedabad HSR (sample) | Three sample stations in seed; confirm exact IDs in repo (Boisar, Surat, Ahmedabad referenced) |
| Services | Five sample services; **H1, H2, H3** referenced | Confirm in seed |
| **H1 direct** | Boisar → Ahmedabad, dep 08:30, arr 11:00, via Surat, **₹1,200** | Primary direct demo |
| **H2 connecting** | 09:00 departure, change at Surat; **₹980**, arrives **12:15** | Test H2→H1 and H2→H3 |
| Delay event | H1 +5 min → ETA **11:05**, persisting after refresh | T11 |
| Platform change | Platform 1 → 2 (alert text per PS01) | Notification G |
| Formation cases | **C1 / seat 11B** and **C2 / seat 12A** | Boarding zone must differ correctly |
| Zone concept | "Board at Zone D · Platform 2 · Coach C2 · Seat 12A" | Illustrative only |
| Time zone | `Asia/Kolkata`, explicit date/time encoding | No implicit date mismatch |
| Money | Integer minor units; per-person vs party totals explicit | |
| Demo date | **Verify year and weekday in seed.** The earlier plan mentions "29 January" | Do not silently adopt a mismatched mockup date |

**Budget logic (T14).** One passenger: ₹980 via Surat arriving 12:15 vs ₹1,200 direct arriving 11:00 (75 minutes earlier).
- **Soft target ₹1,000:** show the ₹1,200 direct as a worthwhile exception, explain "+₹200 over your target, saves 75 min".
- **Strict ceiling ₹1,000:** the direct option is excluded.
- ⚠ Cost-basis note: the gap between the two itineraries is ₹220; "₹200" is the excess over a ₹1,000 target. The UI must always state which basis it is using.

---

## 7. Functional requirements

### 7.1 Planner and discovery (Group A)

| ID | Requirement | Pri |
|---|---|---|
| PLN-01 | Entry points: **Find a train**, **Help me plan**, **My Trip**; plus Tickets/history and persistent voice-guide access. Default to active trip if one exists, else the corridor search | P0 |
| PLN-02 | Search form: origin, destination (full station names, not codes), date or range with validation, traveller count, service filter **Bullet only / Regular rail only / Both** | P0 |
| PLN-03 | Results show departure/arrival, duration, intermediate stops, train type, availability for the **whole party on every leg**, transfer risk, fare (per person and party) | P0 |
| PLN-04 | Dates are honoured, or the UI states explicit seed coverage. Reverse direction only if supported; otherwise explain | P0 |
| PLN-05 | Selecting a result card shows its timeline and route trace; **only an explicit Continue** advances to seats | P0 |
| PLN-06 | Connecting results fetch each boarding leg's real origin/destination; unsupported ones are labelled **planning-only** | P0 |
| PLN-07 | Preferences change results: party capacity, step-free needs, transfer buffers from the station graph (not a flat 6 min) | P0 |
| PLN-08 | Rank by **money / time / effort** (walking, transfers, luggage, sleep disruption, step-free); explain each alternative in one sentence | P1 |
| PLN-09 | Soft target vs strict ceiling budget with explicit exception explanation (see §6) | P1 |
| PLN-10 | Split view: form + route map, comparable cards, selected timeline; selections preserved on Back | P1 |
| PLN-11 | Voice/text planning **fills the same editable fields** (no mandatory chat thread). Handles mixed Hindi/English and short prompts (e.g. "वसई to Banaras in January", "Boisar to Ahmedabad in January") | P1 |
| PLN-12 | Ambiguity never becomes a silent default: unknown towns, direction, year/date, flexible month → compact skippable clarifying choices. Ask only material questions (deadline, party, budget, priority, flexibility, access). Never infer a wedding/family stay | P1 |
| PLN-13 | Nearby stations, wider dates, optional relatives' stopover, overnight transfers, feeder legs, as data permits, each labelled with booking boundaries | P2 |
| PLN-14 | An LLM only **interprets language**; timetable/graph routing, inventory, fares and ranking come from rules and fixtures. Optional server-side adapter; full function without API keys | P1 |

### 7.2 Ticketing and inventory (Group B)

| ID | Requirement | Pri |
|---|---|---|
| BKG-01 | Train silhouette → coach → actual seat layout (rows, window/aisle, accessible, doors, luggage) with keyboard list alternative | P0 |
| BKG-02 | Direct 08:30 H1: seat map renders each coach's own seats; occupied seats unselectable; Continue disabled until valid | P0 |
| BKG-03 | **Every passenger has a seat on every boarding leg**; assignment UI per passenger × leg | P0 |
| BKG-04 | Server computes occupied intervals from true boarding/alighting stop indices; non-overlapping use of the same seat is allowed | P0 |
| BKG-05 | Hold with expiry countdown; holds respected by search/map/confirm; expired holds released | P0 |
| BKG-06 | **One atomic confirmation** (all seats or none), server-authoritative fare, idempotency key for retries | P0 |
| BKG-07 | QR encodes an opaque booking reference or minimal verifiable token; no passenger PII. Readable reference and itinerary shown | P0 |
| BKG-08 | Ticket shows true end-to-end itinerary, grouped by boarding service (contiguous stops on one service are **one** leg), each passenger's seats, leg status, platform revision | P0 |
| BKG-09 | Direct links and refresh work for all ID routes (ticket, trip, station, board, arrival…); invalid IDs recover gracefully | P0 |
| BKG-10 | Cached last-known pass offline with last-updated label; no new bookings offline; clear-cache control | P1 |
| BKG-11 | Adjacent-seat suggestion for groups | P1 |
| BKG-12 | Optional same-train seat change with explicit consent and demo operator rules | P2 |
| BKG-13 | Cancellation / change / rebooking **preview** (sample fare rules) | P2 |
| BKG-14 | Book for someone else; simplified passenger view | P2 |
| BKG-15 | No fake payment. A clearly labelled "Confirm (demo)" step | P0 |

### 7.3 Boarding (Group D)

| ID | Requirement | Pri |
|---|---|---|
| BRD-01 | Show platform, boarding time/status, gate, cutoff, coach, door/zone from **one trip snapshot** | P0 |
| BRD-02 | Zone derived from service formation + orientation + stopping marker + platform geometry + booked coach. **No hardcoded C2.** Missing data → "zone unconfirmed" | P0 |
| BRD-03 | Platform/formation change recomputes zone, route, ticket, alerts and guide **together**; seat unchanged unless an explicit reassignment occurs; message computed from the *old → new* platform | P0 |
| BRD-04 | Platform strip aligned to coach doors; selected-coach state; seat legend | P1 |
| BRD-05 | Stale announcements invalidated when the revision advances | P0 |

### 7.4 Station navigation (Group E)

| ID | Requirement | Pri |
|---|---|---|
| NAV-01 | Route: entry → security → gate → platform → boarding zone/door → seat, with signed landmarks and floor levels, not raw node codes | P0 |
| NAV-02 | Multiple entrances; passenger selects one; approach time changes with it | P0 |
| NAV-03 | Facilities (water, toilets, lifts, help desk, parking, taxi) with detour time | P0 |
| NAV-04 | Accessibility: step-free shortest feasible route; lift closure re-routes or says "get staff assistance" when no path exists; never claim an impossible step-free path | P0 |
| NAV-05 | **Leave-by**: from boarding cutoff, entrance, walking/security allowance, access needs and feeder schedule; show last viable feeder, an earlier alternative and spare minutes | P1 |
| NAV-06 | Outdoor: permission-based GPS or manual landmark; attributed map tiles where permitted; offline diagram fallback. Distinguish device / manual / simulated-train markers | P1 |
| NAV-07 | Indoor: structured station graph with signed landmarks, optional scanned location marker. **Never claim GPS locates a seat indoors** | P1 |
| NAV-08 | Cutaway ↔ floor-plan toggle, route overlay | P1 |
| NAV-09 | Parking and taxi guidance, pickup bays | P0 |

### 7.5 Live status and Journey Mode (Groups C, F)

| ID | Requirement | Pri |
|---|---|---|
| JRN-01 | Boarding event enables Journey Mode; **not inferred from elapsed time alone** | P0 |
| JRN-02 | Shows current position, next station, ETA, service status, delay, update timestamp; destination, coach and seat at a glance | P0 |
| JRN-03 | Shared simulation clock + ordered event revisions drive position, delay, next stop and progress. Delay +5 on H1 gives **11:05**, also after refresh | P0 |
| JRN-04 | Stage lifecycle: selected → held → confirmed → approaching station → at station/boarding → onboard → transfer (if needed) → arrived → completed. Transitions enforced, persisted, recoverable after refresh/restart | P0 |
| JRN-05 | Transfer risk: when threatened, show buffers, feasible alternatives, which bookings stay valid, explicit action. **No silent rebooking** | P1 |
| JRN-06 | Arrival: correct exit, accessible path, taxi/pickup bay, facilities, onward leg. Finishing clears the active selection but keeps history | P0 |
| JRN-07 | Optional revocable, time-limited pickup link; excludes QR, fare, seat; explicit consent | P2 |
| JRN-08 | Demo drawer (pause/reset/advance, delay, platform change, lift closure, unknown formation) **separate** from passenger UI, labelled, and resets only disposable scenario data | P0 |

### 7.6 Notifications (Group G)

| ID | Requirement | Pri |
|---|---|---|
| ALR-01 | Four PS01 alerts: **"Your train departs in 30 minutes."**, **"Proceed to Platform N."**, **"Platform changed from X → Y."**, **"Your destination is approaching."** | P0 |
| ALR-02 | Each alert has persisted event identity, revision, due time, read state; clock-driven; replay-safe; **exactly once** after refresh | P0 |
| ALR-03 | In-app reliable fallback; optional browser notifications on permission. Do not claim delivery while the app is closed unless truly supported | P0 |
| ALR-04 | Extra alerts: lift closure, transfer risk, arrival | P1 |
| ALR-05 | Predictive delay alerts | P2 |

### 7.7 Assistant / guide

| ID | Requirement | Pri |
|---|---|---|
| AST-01 | Guide route reachable from header (no dead link); answers use the **actual** trip, current leg, latest platform/coach/seat, last confirmed landmark | P0 |
| AST-02 | Follow-ups ("Which platform?" → "How do I get there?"), repeat, stop, typed input | P0 |
| AST-03 | Speech recognition/synthesis where available; microphone denied → typed fallback; unsupported browser → typed | P1 |
| AST-04 | Uncertain location → ask for a landmark or to find staff | P1 |
| AST-05 | Deterministic core with no API key; optional server-side LLM adapter; structured output validated; model never writes bookings or invents trip facts; no QR/PII sent to an external LLM by default | P1 |
| AST-06 | English + Hindi/mixed parsing first; other languages only when genuinely implemented | P1 |

### 7.8 Accessibility (cross-cutting)

| ID | Requirement | Pri |
|---|---|---|
| ACC-01 | Keyboard-only full journey; logical focus order; visible focus | P0 |
| ACC-02 | Accessible seat names/status ("Coach C2, seat 12A, window, available"); no colour-only state | P0 |
| ACC-03 | Live announcements for alerts and revision changes (aria-live) | P0 |
| ACC-04 | Reduced-motion respected; animation never mandatory; instant shortcuts | P0 |
| ACC-05 | Contrast, labels, landmarks; automated checks run. A human screen-reader trial is recorded as **NOT RUN** unless actually performed | P1 |

---

## 8. Domain model and invariants

**Entities:** station (ID, full name, aliases) · service template · dated service instance · ordered stop times · segment index · boarding leg · inventory keyed by `service instance + coach + seat + segment` · passenger (scoped to a booking) · hold (owner, expiry) · booking (immutable reference) · trip snapshot · state revision · event/notification (id, revision, due time, read) · location provenance.

**Invariants**
1. **Boarding leg ≠ track segment.** Contiguous stops of the same service form one boarding leg; an intermediate stop is not a transfer. A change of service is recorded separately.
2. Every confirmed passenger has **one valid seat on every bookable boarding leg** (or an explicitly agreed permitted split-seat interval).
3. Confirmation runs in one transaction that checks all occupied intervals and commits all seats or none. A unique occupancy constraint prevents overlapping reservations for the same segment.
4. Server validates service, date, leg bounds, seat existence, assignment coverage, fare, hold ownership and expiry.
5. A stable idempotency key makes retries safe.
6. Never sell a missing leg as confirmed. No partial success unless the passenger separately and explicitly chooses it, with per-leg statuses.
7. **One trip snapshot** (or equivalent selectors) feeds every screen: itinerary, passengers/seats, current leg, stage, schedule + updated time, latest platform/gate/formation/door/zone, location source, revision. Older revisions are rejected; stale selectors, routes and guide answers are invalidated.
8. Unknown stays unknown. Do not guess zones, positions or fares.
9. Money in integer minor units. Time zone `Asia/Kolkata`. No implicit cross-midnight or invalid-direction trips.
10. QR is a pass reference, **not** an official railway credential.

---

## 9. Experience and visual specification

**Direction:** a premium high-speed passenger product, not a generic admin dashboard. *Proposed*, not an official brand guide.

- **Palette:** off-white neutral canvas, dark navy text, restrained teal wayfinding, amber warnings, red only for errors.
- **One** logo, nav and type scale across all screens. Nav: My Trip · Search/Find a train · Help me plan · Tickets · voice guide.
- **Desktop (≥1280):** map-led main area plus an actionable trip/next-action panel; no narrow column lost in whitespace.
- **Mobile (320–430):** next action + ticket first, stacked sections, expandable map, bottom sheet, safe-area spacing, persistent ticket and voice controls that never obstruct content. **No horizontal scroll.**
- **Imagery:** purposeful hero visuals (rights-cleared or clearly concept/simulated), contrast overlays, optimized local assets with fallbacks. No giant decorative image hiding controls. No hotlinks.
- **Central interaction:** route → train → coach → seat zoom, reusable at booking and at boarding, driven by real seat/formation data. Works by click and key, with an instant shortcut and reduced-motion mode.
- **Labels:** all geometry and station art labelled *conceptual* or *simulated*. Concept art is design guidance, never an interactive map.
- **States everywhere:** loading, empty, error, retry, permission-denied, offline, stale.

| Screen | Must contain |
|---|---|
| Home / Search | Corridor visual, usable form, three rail filters, guided planning, active-trip shortcut, no blocking intro |
| Results | Map traces, comparable cards, selected timeline, priority controls, explicit Continue |
| Seat / Review | Train silhouette, coach selector, dynamic seat states, legend, per-leg/person assignment, hold timer, cost review |
| Ticket | Correct itinerary, QR + reference, passengers/seats, platform revision, offline save + last updated |
| My Trip / Approach | Next action, deadline, ticket, map/GPS/manual input, leave-by, entrance |
| Station / Board | Cutaway/floor toggle, route, landmarks, facility + step-free filters, zone/door strip, change alert |
| Onboard | Route progress, next stop, ETA, delay, update time, destination/coach/seat, transfer action, ticket |
| Arrival | Exit/pickup/onward leg, accessible path, finish trip, optional share |
| Guide / Alerts | Contextual typed/spoken answer, repeat/stop, readable live notices |

---

## 10. Non-functional requirements

**Security & privacy**
- No secrets committed; `.env.example` with placeholders only. API keys server-side.
- Parameterized SQL; validate sizes, types, IDs, dates, party count, enums, state transitions; generic user errors, detailed internal logs without sensitive payloads.
- Opaque IDs or clearly isolated single-user demo; no guessable access to another trip.
- Permission-first GPS, speech, notifications; manual and typed alternatives; minimal location retention; offline cache limited to necessary pass data.
- If deployed: auth/session, CORS, CSRF, rate limiting, secure headers, HTTPS. Do not claim production security that is untested.

**Reliability**
- SQLite transactions, migrations that preserve data, isolated test DB (**tests must never delete the application DB**), restart/resume, multiple tabs, back/reload, timeouts, graceful provider fallback.

**Performance & portability**
- Reproducible local run from README; small dependencies; optimized local assets; Node version recorded (audit used Node 24).

**Honesty**
- Every sample fare, station, status, date is labelled. No "live", "official" or precision claims unless true.

---

## 11. Success measures

Measured on the prototype only. **No invented statistics.**

| Measure | How |
|---|---|
| All P0 gates pass | `acceptance.md` matrix, evidence attached |
| Nine-step flow completes in a normal browser (direct, group, connecting) | T18 |
| Time to locate the revised boarding zone after a platform change | Small usability trial if feasible; record sample size and observations |
| Wrong-zone choices | Same trial |
| Taps/screens from search to ticket | Counted from the real flow |
| Number of separate services replaced by one flow | Descriptive |
| Comparison vs existing approaches (for PPT) | Dated, verified sources only |

**Team's suggested first-rebuild acceptance:** a teammate independently books a non-default seat, reopens it, finds the revised zone, reads/hears the same instruction and reaches the correct destination after a delay, on phone and desktop.

---

## 12. Release and demo requirements

- `README.md`: install, run, test, env, demo steps, reset, known limits, provider integration boundaries.
- Repeatable scenario seed; safe demo reset; demo events visibly labelled.
- Evidence folder: screenshots (1440, 390, 320), test output, console/network notes, with date/time, commit, seed.
- Tracker files at repo root: `STATUS.md`, `BUILD_LOG.md`, `NEXT.md`.
- Final commit/push only with permission and an available remote.

## 13. Risks, assumptions, open decisions

**Risks**
- R1. Repo HEAD may have moved beyond audit `1a8a8f7`; re-baseline first.
- R2. Legacy tests delete the app DB; isolate before running.
- R3. Group + multi-leg atomicity is the highest-complexity backend task.
- R4. Mobile overflow measured at 390 px (guide 476, ticket 550, station 444); fixed-width grids need replacing.
- R5. The previous ten-hour prompt and original build kit were not recovered; these documents are a reconstruction.
- R6. Only the Zone D concept image was recovered; six other concepts may live in the repo under `assets/visuals/`.

**Assumptions**
- Simulated data is acceptable per PS01. React/Express/SQLite stays unless a compelling tested reason appears.

**Open decisions (non-blocking; pick a default and log it)**
- O1. Final corridor dataset size and connecting services.
- O2. Flight comparison in round zero (default: no, P2).
- O3. Supported languages (default: English + Hindi).
- O4. Demo date/year (verify seed).
- O5. Cost basis wording for budget exceptions (§6).
- O6. Source of boarding-zone / formation data (default: simulated fixtures).

## 14. Out of scope and honesty rules

Do not implement or imply: real payments, real inventory, authorized rail feeds, true indoor positioning, real train tracking, verified Street View, official logos. Do not treat P2 as approved scope or trade P0 for it. Never certify success from a diagnostic bypass; never mark NOT RUN as PASS.
