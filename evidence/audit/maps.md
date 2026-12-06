# Map / Station Subsystem Audit

Repo: `C:\Users\Intel\Desktop\projects\MAHSR-connect-main\repo`
Scope: corridor Leaflet map, indoor station graph, station data, routing.

## 1. Executive summary

- **Indoor station graphs: exactly ONE** — Boisar (`BSR`), hardcoded as a single `scenario.stationMap` object in `data/scenario.json:464-683`. It is shared by every station in the app; there is no per-station graph, no `BSR`/`SRT`/`M`/`ADI` selector, and **no MMCT station exists** in the fixture at all (corridor starts at `M` = Mumbai BKC).
- Geometry **is** structured as nodes + edges (not freehand), but the graph is **single-floor, BSR-only, and semantically thin** (no `floor`, no `type`, no `accessible` flag on nodes, no lift IDs, no platform/coach attributes).
- Routing is implemented **three times** (server + two client copies), all using the same Dijkstra over the same single graph. The client ignores the server-computed `stationRoute`.
- The corridor map (`RouteMap.tsx`) uses hardcoded `CORRIDOR` coordinates, Esri raster tiles, and shows only a text note when tiles fail — **no offline SVG fallback**.
- There is **no `/stations/:code` explorer route** (client or API). `/api/stations` returns a flat list; `/station/:id` is the trip-boarding page keyed by booking id, not station code.

## 2. Data model

### Corridor stations (`data/scenario.json:13-86`, typed `StationInfo` `client/src/types/api.ts:25-30`)
Tuple array `[code, name, lat, lon]`:
`M` Mumbai BKC, `THN` Thane, `VIR` Virar, `BSR` Boisar, `VAP` Vapi, `BLM` Bilimora, `SRT` Surat, `BRC` Bharuch, `VDD` Vadodara, `AND` Anand, `ADI` Ahmedabad, `SBR` Sabarmati.
No platform, zone, floor, accessibility, or indoor-graph reference per station. `StationCode` is an open union (`api.ts:6-19`).

### Indoor graph (`data/scenario.json:464-683`)
```
stationMap: {
  nodes: { [id: string]: [x: number, y: number] },   // SVG viewBox 0..720 x 0..310
  edges: [from: string, to: string, minutes: number, stepFree: boolean][],
  edgeColumns: ['from','to','minutes','stepFree'],
  bidirectional: true,
  amenities: { [key]: { node, label, tag, stepFree } }
}
```
- **20 nodes**: `east, parking, taxi, security, help, stairs, lift, concourse, water, wc, g1, g2`, platform-zone nodes `p1C,p1D,p1E,p1F`, `p2A,p2B,p2C,p2D`.
- **20 undirected edges** with minute weights. Stair edges (`security→stairs`, `stairs→concourse`) have `stepFree:false`; everything else `true`.
- **No floor/level field anywhere.** "Floors" are only implied by prose labels (`stairs`/`lift` "to concourse") and the SVG's upper/lower platform bars.
- **No node type field** — the UI infers semantics by string id (`n === 'lift'`, `n.startsWith('p')`, amenity id list).
- **No per-station identity** — `stationMap` is top-level, so the UI must assume BSR for every trip (and does: "Boisar station" hardcoded at `StationBoarding.tsx:238,382`).

### Zone / coach data (`data/scenario.json:402-424`, `formation` above)
- `platformZoneOrder: { "1": ["C","D","E","F"], "2": ["A","B","C","D"] }`.
- `formation: ["C1","C2","C3","C4"]`, `initialPlatform: 1`, `boardingOpens: 08:05`, `boardingCloses: 08:25`.
- Zone is derived from coach index, not from any platform/coach graph.

## 3. Server routing — `computeStationRoute`

`server.js:354-455`
- Signature: `computeStationRoute({ platform=1, zone='D', stepFree=true, liftClosed=false, startNode='east' })`.
- Target: `` `p${platform}${zone}` ``, with fallback to `g${platform}` then `concourse` if the zone node is absent (`server.js:358-359`).
- Builds adjacency from `provider.getStationMap()`; drops edges when `stepFree && !edgeStepFree`; drops any edge touching `lift` when `liftClosed` (`:363-368`); honours `map.bidirectional`.
- O(V²) Dijkstra (`:370-394`), returns:
```
{ reachable, requiresAssistance, stepFree, liftClosed, startNode, targetNode,
  nodes: string[], totalMinutes: number|null,
  coordinates: [{ id, x, y, label }],
  instructions: string[] }
```
- Unreachable branch returns the "go to Help Desk" instruction (`:396-411`).
- **No floors**, no floor transitions, no per-edge instruction verbs, no accessibility attributes beyond the edge boolean.
- Consumed only by `GET /api/trips/:id` (`server.js:1545-1615`), which also derives `zone` via `defaultZoneForService` (`:1359-1361`) → `zoneForCoachOnPlatform` (`:1350-1358`). Emits `stationRoute` in the trip payload (`:1615`).
- `getStationMap()` / `getAmenities()` are thin pass-throughs: `data/provider.js:172-178`, exported `:326-327`.

## 4. Client routing (duplicated)

### `client/src/pages/StationBoarding.tsx`
- Local `dijkstra(nodes, edges, start, goal, stepFree, liftClosed)` at `:28-77` — an **independent copy** with the same filtering rules. Builds undirected adjacency unconditionally (`:41-44`), ignoring `bidirectional`.
- Reads graph from `scenario.stationMap` (`:152-153`), amenities fallback `:154-160`.
- Target `p${platform}${zone}` with **no fallback** to gate/concourse (`:162`), so an unknown zone yields `Infinity` and the "assistance required" branch.
- Step-free state is synced with global a11y (`:105-112`); lift state from `trip.liftClosed ?? demoState.liftClosed` (`:142`).
- Renders the indoor **SVG** from graph nodes/edges (`:378-535`): viewBox `0 0 720 310`, hardcoded platform bars for P1/P2, edges coloured blocked/on-path, nodes coloured by role, target callout with coach/seat.
- Ordered steps + spoken text hand-built from ids and `NODE_LABELS` (`:7-20`, `:172-205`). Lift-vs-stairs inferred by `path.includes('lift')` (`:192`).
- Coach strip (`:582-627`) maps coach → zone via `platformZoneOrder` and supports reverse order; not connected to the graph.

### `client/src/pages/MyTrip.tsx`
- Third copy `dijkstraStation(...)` at `:38-84`; **hardcoded fallback path** `['east','security','lift','concourse','g2',goal]` with `dist:10` when graph missing (`:45-47`).
- Always called with `stepFree:true` (`:190`) — the My Trip summary cannot model stairs-usable routing.
- Uses it for walk minutes + prose; links to `/station/${id}` (`:421`).

### Types
- `Scenario.stationMap: any` (`client/src/types/api.ts:110`) — untyped, no `StationMap` interface.
- Client never reads the server `stationRoute`; no `StationRoute` type exists.

## 5. Corridor map — `client/src/components/RouteMap.tsx`

- Props `RouteMapProps` `:8-21` (legs, service, times, delays, progress, interactive, device option).
- **Hardcoded `CORRIDOR: StationGeo[]`** `:39-52` and `STATION_BY_CODE` `:54-56`. Coordinates are a **second copy** of the corridor and differ slightly from `scenario.stations` (e.g. BSR `19.802/72.746` vs `19.8/72.76`; M `19.0655` vs `19.06`).
- **Hardcoded `LANDMARKS`** `:58-65` (BSR home/entrance/P1/P2, Surat concourse, Ahmedabad exit).
- **Tile provider**: Esri ArcGIS `Canvas/World_Light_Gray_Base` and `World_Dark_Gray_Base` (`:67-70`), `maxZoom 19`, attribution `TILE_ATTRIBUTION` (`:71-72`), theme-switched (`:343-359`).
- Tile handling: counts `tileerror`; after 3 errors sets `tileError` (`:350-354`). **Fallback is only a text status line** ("Map tiles are offline right now…", `:575-579`). No SVG/canvas vector fallback is rendered, and the Leaflet pane stays empty/grey.
- Route layer: dashed full-corridor polyline + active route polyline + halo, station markers with popups (`:362-443`).
- **fitBounds**: `map.fitBounds(activeLine.getBounds(), { padding:[34,34], maxZoom:9, animate:false })` (`:422-424`). Map initial view `[21.2,72.9]` zoom 7 (`:320`); resize handled by `ResizeObserver` + window resize (`:324-328`).
- **Selected-route sync**: origin/destination derived from `legs[0].from` / `legs.at(-1).to` with fallbacks `BSR`/`ADI` (`:184-188`); route slice re-ordered to travel direction (`:240-245`); Progress driven by `clock` vs dep/arr + delay (`:229-237`), with manual jumps/play (`:593-623`). No URL/query sync and no station-code selection UI.
- `tileLayer` recreated per theme; route effect deps include `resolvedTheme` so it rebuilds on theme flip (`:430-443`).
- Used by `Results.tsx:494`, `Onboard.tsx:445`, `MyTrip.tsx:736`.

## 6. API surface

- `GET /api/scenario` `server.js:969` → full fixture incl. `stationMap`.
- `GET /api/stations` `server.js:970` → `provider.getStations()` (flat list).
- `GET /api/trips/:id` `server.js:1545` → includes `stationRoute` + `platform/zone/liftClosed`.
- **No `GET /api/stations/:code`, no indoor-graph-by-station endpoint, no `/api/stations/:code/route`.** `api/handler.js` just forwards all `/api/*` to the Express app. `vercel.json:11-15` has no station-specific route.

## 7. Client routes

`client/src/App.tsx:31-51`:
- `/station/:id` → `StationBoarding` (`:41`) where `id` is a **booking/trip id**, not a station code.
- No `/stations`, `/stations/:code`, or station explorer page. `Navbar.tsx:50-54` only treats `/station` as a trip sub-route.
- `StationBoarding` hardcodes "Boisar station" in the header and SVG aria-label (`:238`, `:382`).

## 8. Lift closure / step-free

- Global lift state: `demoState.liftClosed` / `trip.liftClosed`; toggled via demo events `close_lift`/`open_lift` (`AppContext.tsx:483-514`, `DemoControls.tsx:131-143`, `server.js` demo event handler).
- Routing filter: remove any edge whose endpoint id is literally `lift`. This is **id-based**, so it only works for a graph that names the node `lift`; no lift entity, no per-lift outage, no escalator/ramp/boarding-gap handling.
- Step-free filter: single boolean per edge; no surface/grade/slope/tactile-paving/gap attributes, no accessible-entrance or accessible-toilet flags on nodes (amenity `stepFree` exists but is unused by routing).
- UI surfaces "Assistance required / Help Desk" on unreachable (`StationBoarding.tsx:309-317, 347-349`; `server.js:396-411`).

## 9. Gaps vs a graph-driven, floor-aware explorer

1. **One graph only, BSR.** No SRT / Mumbai BKC / ADI / MMCT indoor data; MMCT absent from the corridor entirely.
2. **No floor model.** No `floor`/`level` on nodes, no vertical-transition edge type, no multi-level rendering or per-floor filtering.
3. **No station identity in the graph.** `stationMap` is top-level and untyped (`any`); cannot key graphs by station code.
4. **No `/stations/:code` explorer.** No API endpoint and no client route; `/station/:id` is booking-scoped.
5. **No server→client contract.** Server `stationRoute` is ignored; three divergent Dijkstra copies (incl. a hardcoded fake path in `MyTrip.tsx:45-47`).
6. **Id-based semantics.** Lift/stairs/platform detection via string matching (`'lift'`, `startsWith('p')`), so nothing scales to real station models.
7. **No offline SVG fallback** for the corridor map — only a text note; tiles are third-party Esri with no bundled/vector fallback.
8. **Hardcoded corridor/landmarks** duplicated in `RouteMap.tsx` instead of using `scenario.stations` / provider data; coordinates drift.
9. **No platform/coach-to-graph binding.** Zone is derived from coach index in UI and server separately; graph nodes `p{platform}{zone}` are not validated against `platformZoneOrder`, and client has no `g{platform}`/`concourse` fallback.
10. **Weak accessibility model.** No per-lift status, ramp/escalator, tactile path, entrance accessibility, or "avoid stairs but allow escalator" nuance; `stepFree` is a global checkbox.
11. **No POI/amenity routing.** Amenities are chips only; no "route to toilet/help desk" targets.
12. **No tests for multi-station/floor behaviour** — `tests/phase1.test.js:48,140-145` only asserts BSR amenities + one route + lift-closed case.

## 10. Files / symbols index

| Area | File / symbol |
|---|---|
| Indoor graph data | `data/scenario.json:464-683` (`stationMap`) |
| Corridor station list | `data/scenario.json:13-86`; `data/provider.js:9-12,126-132` |
| Zone/coach data | `data/scenario.json:402-424` |
| Provider accessors | `data/provider.js:172-178` (`getStationMap`, `getAmenities`), `:305-338` exports |
| Server routing | `server.js:354-455` (`computeStationRoute`); `:1350-1361` (`zoneForCoachOnPlatform`, `defaultZoneForService`); `:1545-1615` (`/api/trips/:id`) |
| API routes | `server.js:963-970`, `:1545`; `api/handler.js:1-15`; `vercel.json:11-15` |
| Client indoor route | `client/src/pages/StationBoarding.tsx:28-77` (`dijkstra`), `:152-205`, `:378-535` (SVG) |
| Client second copy | `client/src/pages/MyTrip.tsx:38-84` (`dijkstraStation`), `:190` |
| Corridor map | `client/src/components/RouteMap.tsx:39-72` (data/tiles), `:311-443` (Leaflet), `:575-579` (offline note) |
| Types | `client/src/types/api.ts:6-30`, `:92-129` (`Scenario.stationMap: any`) |
| Routes | `client/src/App.tsx:31-51`; `client/src/components/Navbar.tsx:50-54` |
| Lift state | `client/src/context/AppContext.tsx:483-514`; `client/src/components/DemoControls.tsx:131-143`; `client/src/hooks/useNotifications.ts:55-66`; `client/src/components/Alerts.tsx:47-59` |
| Tests | `tests/phase1.test.js:48,140-145` |
