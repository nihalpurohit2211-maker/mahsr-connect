# MAHSR Connect — Orchestrator Plan

Base branch: `midnight-session-1` (target: nihalpurohit2211-maker/mahsr-connect)
Baseline checkpoint: `5f12a83` — integrated richer local source (12 stations, 206 files).
Gates green at C0: `npm run check:type`, `npm run build`, `npm test` (6/6), `npm run qr:test`.

## Rules
- One worker = one task = one worktree = one branch (`agent/<task-id>`).
- Exclusive file ownership; shared files (`server.js`, `App.tsx`, `AppContext.tsx`, `types/api.ts`, `index.css`, `package.json`) are integrated serially by the lead or an integration owner.
- Every completed branch reviewed by `reviewer` before merge; merge only green.
- Evidence in `evidence/audit|checkpoints/`; reports ≤120 words.

## Task graph

### Wave 0 — audit (running, read-only)
| ID | Scope | Output |
|---|---|---|
| S01 | Frontend shell/routes/tokens/nav | evidence/audit/frontend.md |
| S02 | Backend endpoints/booking/storage/security | evidence/audit/backend.md |
| S03 | Maps/station graph/indoor | evidence/audit/maps.md |
| S04 | Voice/a11y | evidence/audit/voice-a11y.md |
| S05 | Browser baseline + screenshots | evidence/audit/browser-baseline.md |

### Wave 1 — foundation (parallel after audit)
| ID | Task | Owner files (exclusive) | Acceptance |
|---|---|---|---|
| T01 | Design shell: top nav + hover/pin left rail + mobile drawer + tokens + SVG icon system | components/Navbar.tsx, components/AppShell*, index.css, styles/navbar.css, assets/icons.svg | Q12,Q13; keyboard, breakpoints |
| T02 | Backend core: validation, security, calendar, convenience-score helper, storage isolation | server.js + new server modules | Q01,Q02,Q14 |
| T03 | Station registry + graph engine + 5 distinct station geometries | data/stations/*.js, server/stations/*.js | Q07,Q08 graph tests |
| T04 | Voice controller core (state machine, mic/TTS lifecycle) + unit tests | client/src/voice/*, hooks/useDictation.ts | Q04 reducer tests |
| T05 | Test harness: browser QA scripts, isolated DB, fixtures | tests/, scripts/qa/* | runnable `test:ui` |

### Wave 2 — features
| ID | Task | Owner files |
|---|---|---|
| T06 | Accessibility profiles + hard constraints + settings UI |
| T07 | Search/Results/HelpMePlan + Leaflet corridor sync + convenience UI |
| T08 | SeatSelection/Review/Ticket/PDF + simulated payment states |
| T09 | Station explorer pages (BSR/SRT/M/MMCT/ADI) + boarding integration |
| T10 | Hands-free Guide booking + global voice intents |
| T11 | My Trips / Onboard / Arrival / disruption recovery |
| T12 | Notifications, phone consent, share token, offline kit |
| T13 | Services: meals, offers, insurance, local transport, luggage, complaints, lost&found, assistance |
| T14 | i18n (EN/HI/MR/GU), responsive polish, reduced motion, a11y fixes |

### Wave 3 — verification & release
| ID | Task |
|---|---|
| T15 | Independent reviewer: full branch diff + typecheck/build/tests |
| T16 | Browser QA: 1440x900, 390x844, 320px, keyboard-only, console/network, all flows |
| T17 | Visual review vs approved storyboard; screenshot evidence |
| T18 | Release docs (README/STATUS/NEXT/contracts), final push verification |

## Integration checkpoints
C0 baseline (pushed 5f12a83) → C1 shell+backend+stations+voice core → C2 search+booking → C3 maps+voice+a11y → C4 trip+services → C5 release.
