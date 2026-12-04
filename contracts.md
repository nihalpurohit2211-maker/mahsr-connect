# MAHSR Connect · API Contracts

All runtime fixture data is served from `data/scenario.json` through `data/provider.js` and persisted in SQLite (`sql.js`, `MAHSR_DB_PATH` or `data/mahsr.sqlite`). A single typed frontend client (`client/src/services/api.ts`, types in `client/src/types/api.ts`) consumes these endpoints over the same origin (`/api/*`).

## Conventions: Units, IST Dates, Revisions & Provenance

- **Time zone & dates**: All dates (`YYYY-MM-DD`: `2027-01-28`, `2027-01-29` default, `2027-01-30`) and timetable/operation times (`HH:MM`, e.g. `07:35`, `08:30`) are in **`Asia/Kolkata` (IST, UTC+05:30)**. Wall-clock hold expiry and audit timestamps (`expiresAt`, `createdAt`, `updatedAt`) are Unix epoch milliseconds.
- **Units**: Fares and budgets are integer **INR (`₹`)** per passenger. Durations, walks, transfers, buffers, delays, and `ttlMinutes` (default `10`) are integer **minutes**. Station map coordinates are diagram `px`; station `lat`/`lon` are decimal degrees.
- **Revisions & idempotency**: `trip_state.revision` starts at `1` on booking confirmation and increments monotonically on each `POST /api/demo/events` mutation. `GET /api/trips/:id/events?after=<id>` filters alerts by `id > after`. `POST /api/holds` and `POST /api/bookings` accept `idempotencyKey` (returning `retried: true` on replay). `POST /api/demo/events` deduplicates by `eventId` (`deduplicated: true`).
- **Data provenance**: `data/scenario.json` states: `"Synthetic timetable, station geometry, inventory and fares. Coordinates are approximate city centres, not entrance or stopping coordinates."` All 5 services (`H1`, `H2`, `H3`, `R1`, `R2`), seat counts, feeders, and live events are wholly simulated. Cab links open `https://www.rapido.bike/` with estimated fares only.

---

## 1. `GET /api/scenario`

Returns the canonical scenario configuration (dates, stations, services, formation, platform zone mapping, seat layout, station graph, first/last-mile feeders, and provenance).

- **Query/Body**: None.
- **200 OK** (abbreviated):
```json
{
  "provenance": "Synthetic timetable, station geometry, inventory and fares. Coordinates are approximate city centres, not entrance or stopping coordinates.",
  "date": "2027-01-29",
  "defaultDate": "2027-01-29",
  "dates": ["2027-01-28", "2027-01-29", "2027-01-30"],
  "zone": "Asia/Kolkata",
  "currency": "INR",
  "clock": "07:35",
  "minimumInterchangeMinutes": 12,
  "formation": ["C1", "C2", "C3", "C4"],
  "initialPlatform": 1,
  "platformZoneOrder": { "1": ["C", "D", "E", "F"], "2": ["A", "B", "C", "D"] }
}
```

## 2. `GET /api/stations`

Returns the normalized station list from `data/provider.js`.

- **Query/Body**: None.
- **200 OK**:
```json
[
  { "id": "B", "name": "Boisar", "lat": 19.8, "lon": 72.76 },
  { "id": "S", "name": "Surat", "lat": 21.17, "lon": 72.83 },
  { "id": "A", "name": "Ahmedabad", "lat": 23.02, "lon": 72.57 }
]
```

## 3. `GET /api/search`

Searches direct and feasible one-change itineraries, applying clock cutoff (on `2027-01-29`), whole-party segment inventory, minimum interchange (`12` min), dominance collapse, budget rules, and feeder calculations. Returns at most `4` journeys plus `excluded` reasons.

- **Query params**:
  - `from` (**required**): Station ID (`B`, `S`, `A`)
  - `to` (**required**): Station ID (`B`, `S`, `A`)
  - `date`: `2027-01-28` | `2027-01-29` (default) | `2027-01-30`
  - `mode`: `bullet` (default) | `regular` | `both` | `all`
  - `party`: integer `>= 1` (default `1`)
  - `budget` / `budgetTarget`: integer INR (legacy `budgetTarget` defaults `budgetMode` to `soft`; `budget` defaults to `strict`)
  - `budgetMode`: `strict` | `soft`
  - `budgetScope`: `rail` (default) | `door`
  - `firstMile`: `bus` (default) | `cab` | `station`
  - `lastMile`: `bus` (default) | `cab` | `none`
  - `stepFree`: `true` | `false` (default)
  - `sort`: `time` / `fastest` (default) | `cheapest` / `price` | `effort`
- **Sample request**:
  `GET /api/search?from=B&to=A&date=2027-01-29&mode=bullet&party=1&budget=1000&budgetMode=soft&budgetScope=rail&sort=fastest`
- **200 OK** (abbreviated):
```json
{
  "from": "B",
  "to": "A",
  "date": "2027-01-29",
  "mode": "bullet",
  "count": 2,
  "journeys": [
    {
      "journeyId": "H1",
      "date": "2027-01-29",
      "legs": [{ "id": "H1:0->2", "serviceId": "H1", "serviceName": "Corridor Express", "railType": "bullet", "from": "B", "to": "A", "dep": "08:30", "arr": "11:00", "fare": 1200, "segmentStart": 0, "segmentEnd": 1 }],
      "railFare": 1200,
      "externalFareEstimate": 45,
      "doorTotal": 1245,
      "duration": 150,
      "changes": 0,
      "capacity": 8,
      "decidingDifference": "Earliest arrival (11:00) · +₹220 door vs lowest · Direct",
      "budgetException": { "extraCost": 200, "timeSaved": 75, "scope": "rail", "bestWithinFare": 980, "bestWithinArr": "12:15", "journeyArr": "11:00" }
    },
    {
      "journeyId": "H2->H3",
      "date": "2027-01-29",
      "legs": [
        { "serviceId": "H2", "from": "B", "to": "S", "dep": "09:00", "arr": "10:10", "fare": 400, "segmentStart": 0, "segmentEnd": 0 },
        { "serviceId": "H3", "from": "S", "to": "A", "dep": "10:30", "arr": "12:15", "fare": 580, "segmentStart": 0, "segmentEnd": 0 }
      ],
      "interchange": 20,
      "railFare": 980,
      "doorTotal": 1025,
      "duration": 195,
      "changes": 1,
      "capacity": 3,
      "decidingDifference": "Arrives 75 min later (12:15) · Lowest door total (₹1025) · 1 change (20 min)"
    }
  ],
  "excluded": [
    { "journeyId": "H2->H1", "services": ["H2", "H1"], "reason": "impossible_transfer", "detail": "H1 departs 09:43 before H2 arrives 10:10 at Surat." }
  ]
}
```
- **400 Bad Request**: `{ "error": "from and to required" }`

## 4. `GET /api/runs/:id/seats`

Returns per-coach seat availability across all segments from `from` to `to`, checking both confirmed `bookingId`s and unexpired `holdId`s.

- **Path param**: `id` (service ID, e.g. `H1`)
- **Query params**: `from` (**required**), `to` (**required**), `date` (default `2027-01-29`)
- **Sample request**: `GET /api/runs/H1/seats?from=B&to=A&date=2027-01-29`
- **200 OK** (abbreviated):
```json
{
  "runId": "H1",
  "date": "2027-01-29",
  "from": "B",
  "to": "A",
  "segments": [0, 1],
  "formation": ["C1", "C2", "C3", "C4"],
  "seatLayout": { "rows": [11, 12, 13, 14], "letters": ["A", "B", "C", "D"], "aisleBetween": ["B", "C"], "windows": ["A", "D"] },
  "availability": [
    {
      "coach": "C2",
      "seats": [
        { "label": "12A", "row": 12, "letter": "A", "free": true, "coach": "C2", "window": true }
      ]
    }
  ]
}
```
- **Errors**: `404 { "error": "unknown run" }` · `400 { "error": "invalid from/to for this run" }`

## 5. `POST /api/holds`

Atomically holds all requested `(serviceId, segmentIndex, coach, seat)` tuples in a single SQLite transaction. Rolls back all seats on any conflict.

- **Body**:
  - `journeyId` (**required**), `seats` (**required**, array of `{ serviceId, segmentIndex, coach, seat, from?, to?, dep?, arr? }`), `ownerSession` (**required**)
  - `date` (default `2027-01-29`), `revision` (optional), `ttlMinutes` (default `10`), `idempotencyKey` (optional)
- **Sample request**:
```json
{
  "journeyId": "H1",
  "date": "2027-01-29",
  "ownerSession": "sess_demo_1",
  "ttlMinutes": 10,
  "idempotencyKey": "hold-key-001",
  "seats": [
    { "serviceId": "H1", "segmentIndex": 0, "coach": "C2", "seat": "12A", "from": "B", "to": "A", "dep": "08:30", "arr": "11:00" },
    { "serviceId": "H1", "segmentIndex": 1, "coach": "C2", "seat": "12A", "from": "B", "to": "A", "dep": "08:30", "arr": "11:00" }
  ]
}
```
- **200 OK**:
```json
{ "holdId": "hold_a1b2c3d4e5f60718", "expiresAt": 1796411700000, "ttlMinutes": 10, "idempotencyKey": "hold-key-001", "date": "2027-01-29" }
```
- **Errors**:
  - `400 { "error": "journeyId, seats, ownerSession required" }`
  - `409 { "error": "conflict: H1 C2/12A" }` or `{ "error": "unknown seat: H1 C2/99Z" }`

## 6. `POST /api/bookings`

Revalidates the active hold, confirms the booking once (idempotent by `idempotencyKey`), writes `booking_legs` and initial `trip_state` (`revision: 1`), and sets `demo_state.activeTripId`.

- **Body**: `holdId`, `ownerSession`, `passengers` (`[{ name, age?, stepFree? }]`), `idempotencyKey` (**all required**).
- **Sample request**:
```json
{
  "holdId": "hold_a1b2c3d4e5f60718",
  "ownerSession": "sess_demo_1",
  "idempotencyKey": "book-key-001",
  "passengers": [{ "name": "Asha Patel", "stepFree": true }]
}
```
- **200 OK**:
```json
{ "bookingId": "bk_9f8e7d6c5b4a3210", "status": "booked" }
```
  (Replay with same `idempotencyKey` returns `{ "bookingId": "bk_9f8e7d6c5b4a3210", "status": "booked", "retried": true }`.)
- **Errors**:
  - `400 { "error": "holdId, ownerSession, passengers, idempotencyKey required" }`
  - `409 { "error": "hold not found for this session" }` · `409 { "error": "hold expired" }` · `409 { "error": "conflict: seat no longer held H1 C2/12A" }`

## 7. `GET /api/trips/:id`

Returns the complete trip snapshot: booking legs, current platform/zone, station Dijkstra route, first/last-mile feeder timings, onboard progress, disruption alternatives (if `connectionUnavailable`), `demoState`, and `alerts`.

- **Path param**: `id` (`bookingId`)
- **Query params**: `stepFree` (default `true`; pass `'false'` to allow stairs), `firstMile` (`bus` | `cab` | `station`), `lastMile` (`bus` | `cab` | `none`)
- **200 OK** (abbreviated):
```json
{
  "tripId": "bk_9f8e7d6c5b4a3210",
  "bookingId": "bk_9f8e7d6c5b4a3210",
  "status": "booked",
  "revision": 2,
  "service": { "id": "H1", "name": "Corridor Express", "railType": "bullet" },
  "legs": [{ "legIndex": 0, "serviceId": "H1", "fromStation": "B", "toStation": "A", "dep": "08:30", "arr": "11:00", "coach": "C2", "seat": "12A", "fare": 500 }],
  "platform": 2,
  "previousPlatform": 1,
  "zone": "B",
  "delayMinutes": 0,
  "date": "2027-01-29",
  "stationRoute": { "reachable": true, "requiresAssistance": false, "nodes": ["east", "security", "lift", "concourse", "g2", "p2B"], "totalMinutes": 10 },
  "onboardProgress": { "status": "pre_boarding", "section": "At Boisar", "nextStop": "Ahmedabad", "eta": "11:00", "delayedEta": "11:00", "progressPct": 0 },
  "disruptionAlternatives": [],
  "demoState": { "clock": "08:10", "liftClosed": false, "connectionUnavailable": false, "eventSeq": 3 },
  "alerts": []
}
```
- **404 Not Found**: `{ "error": "booking not found" }`

## 8. `GET /api/trips/:id/events`

Polls trip alerts by `after` (alert `id`) alongside the current `revision`.

- **Query param**: `after` (optional integer alert `id`)
- **200 OK**:
```json
{
  "tripId": "bk_9f8e7d6c5b4a3210",
  "revision": 2,
  "events": [
    { "id": 1, "tripId": "bk_9f8e7d6c5b4a3210", "type": "platform_change", "previous": "1", "current": "2", "serviceTime": "08:10", "message": "Platform changed from Platform 1 to Platform 2.", "createdAt": 1796411800000 }
  ],
  "count": 1
}
```

## 9. `POST /api/guide`

Key-free rule-based voice/text guide and natural-language planner. Answers trip questions from persisted `trip_state` or parses planning queries (date, Boisar/Surat/Ahmedabad, mode, budget, sort, step-free) into `parsedFields`.

- **Body**: `{ "intent"?: string, "query"?: string, "tripId"?: string | null, "lastLandmark"?: string }`
- **Sample request**: `{ "intent": "Which platform?", "tripId": "bk_9f8e7d6c5b4a3210" }`
- **200 OK**:
```json
{
  "answer": {
    "spoken": "Platform 2. Coach C2 is expected in Zone B.",
    "followups": ["Which platform?", "How do I get there?", "Repeat", "Where is my seat?"],
    "followup": null,
    "parsedFields": {}
  },
  "followups": ["Which platform?", "How do I get there?", "Repeat", "Where is my seat?"],
  "followup": null,
  "parsedFields": {},
  "spoken": "Platform 2. Coach C2 is expected in Zone B."
}
```

## 10. `POST /api/demo/events`

Mutates demo clock, platform/zone, delay, lift state, connection disruption, or boarding/arrival status, incrementing `trip_state.revision` and appending an alert.

- **Body**: `{ "tripId"?: string, "type": string, "current"?: string, "previous"?: string, "serviceTime"?: string, "clock"?: string, "eventId"?: string }`
- **Supported `type` values**: `next_event` (plays scripted steps `08:00` → `08:05` → `08:10` → `10:55` → `11:05`), `platform_change`, `delay_minutes`, `close_lift`, `open_lift`, `make_connection_unavailable`, `board`, `arrive` / `arrival`.
- **Sample request**: `{ "tripId": "bk_9f8e7d6c5b4a3210", "type": "platform_change", "previous": "1", "current": "2", "serviceTime": "08:10", "eventId": "ev-plat-2" }`
- **200 OK**:
```json
{ "ok": true, "type": "platform_change", "revision": 2, "platform": 2, "previousPlatform": 1, "zone": "B", "delayMinutes": 0, "clock": "07:35", "liftClosed": false, "connectionUnavailable": false, "eventSeq": 0 }
```
- **409 Conflict** (when `next_event` is called after all 5 scripted events):
  `{ "error": "All scripted demo events have already been played." }`

## 11. `POST /api/demo/reset`

Clears all tables (`seat_occupancy`, `holds`, `bookings`, `booking_legs`, `trip_state`, `alerts`, `demo_state`, `meta`) and re-seeds from `data/provider.js`.

- **Body**: None.
- **200 OK**: `{ "ok": true, "date": "2027-01-29", "clock": "07:35" }`
