# Build order and estimates
Planning estimates for one uninterrupted coding agent with a functioning local dev environment. Times are active work, not a completion promise. Work sequentially. Ship a thin vertical slice early, then deepen it. At the morning cutoff leave a runnable checkpoint and truthful status. An unfinished gate stays OPEN.
| Phase | Time | Required output and gate |
|---|---:|---|
| 0 Inspect and bootstrap | 20–35 min | Inspect repo and runtime, read kit, create folders and logs, initialize reproducible start/build commands. Serve a shell at a known URL |
| 1 UI shell and vertical slice | 55–85 min | Build responsive shell from design.md and ui-reference/, load fixture, link Search → service → preselected demo ticket preview → My Trip. Clearly distinguish preview from booking. Capture desktop and mobile. Gate U |
| 2 Search and assistance | 60–95 min | Generate candidates across the dated timetable, three rail classes/filters, hard and soft budgets, voice/text search chips, useful no-results path. Gate A |
| 3 Booking and ticket | 65–105 min | Seat list/map, group hold, expiry, passenger review, atomic demo confirmation, QR, offline reference and resume. Gate B |
| 4 Station, service events and arrival | 75–120 min | Station graph, coach zones, gate, step-free path, POIs, time buffer, connected events, automatic Journey Mode after boarding, four alerts and arrival. Gates C–G |
| 5 Voice and newcomer review | 45–75 min | Context follow-up, keyboard journey, no-permission path, correct focus, optional speech, mobile visual polish. Gate V |
| 6 Regression and handover | 40–65 min | Fresh install/start, production build, tests, screenshot walkthrough, fix findings, matrix, handover and PPT outline. Gate R |
| 7 Optional depth | 50–120 min | After core gates, implement split-seat/leave-by depth, then family preference, verified photos, advanced integrations as time allows. Gate X |

Core total **6h00–9h40**. With optional work **6h50–11h40**. Larger integrations and operator onboarding sit outside these estimates. At four hours prioritize completing an actual booking and boarding journey over adding more filters or polishing artwork. If time runs short, finish the PS1 gates before optional integrations. If installed tools, network or device access prevent a test, record the exact limit and continue.

## Recovery and logging
At the start read STATUS.md, inspect actual source and run the last green smoke command. For each gate log timestamp, files, command, exit code or observed UI result, remaining failure and next action. Append decisions when falling back. Reproduce each failure, isolate its smallest cause, fix and rerun. Try a materially different recovery when indicated. If externally blocked, switch to the documented local adapter, exercise both failure and recovery, continue independent phases and revisit before handover. Do not remove a failing test or report an untested feature as passing. Avoid endless retries of auth, quota or missing-device failures. Keep logs free of raw credentials, coordinates and passenger data. Report PASS / FAIL / BLOCKED / UNTESTED counts with evidence.
