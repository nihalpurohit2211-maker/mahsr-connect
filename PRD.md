# Passenger product requirements
Deliver one connected high-speed passenger journey. Help an undecided traveller discover a feasible itinerary, let a decisive traveller book quickly, and guide a booked passenger from home to their seat and onwards to pickup. My Trip is the planned everyday home. The team's 90% figure expresses design priority, not a measured usage statistic.

## Three ways in
| Passenger intent | Entry | First useful action | Handoff |
|---|---|---|---|
| I know my trip | Find a train | Enter origin, destination, date, party; tap Search | Select a service, coach and seats, confirm, open My Trip |
| Help me decide | Help me plan | Type or speak a rough request or use chips | Edit the extracted fields, compare actual options, book through the same flow |
| I've finalized or booked | My Trip | Resume the chosen itinerary or open its ticket | One next action changes as the journey progresses |

Selected but unbooked itineraries show Finish booking. Booked journeys show a pass. No booking shows Search and Help me plan. More than one active booking shows a trip switcher. Tickets is a utility for retrieval. Voice guide is available across all three entries from the first screen. It never requires a separate booking.

## Priority 0 · integrated product
- Support the canonical high-speed trip in scenario.json. Search date, origin and destination, intermediate stops, departure, arrival, total duration and inventory. Sample services support direct and connecting comparisons. Clearly label the demo operating date and provide a shortcut to it. No results outside seeded dates should offer a known available date.
- Assistance lives within search. Parse simple city aliases, dates and priorities with deterministic rules; show editable values; for an unknown city, list supported stops or connection coverage. Unknown dates stay open. Ask one short question if the answer materially changes real candidates. First-time users can finish without typing a sentence. A natural-language provider is optional.
- Compare money, time and effort in concrete units. Show total fare for the party, walking minutes, changes and wait. On a soft budget, show a higher-priced option only with the exact extra cost and gain. Strict budget and step-free needs are hard constraints. Rank confirmed capacity for every leg. Unknown ancillary cost must stay visible. Never label a route cheapest when its material costs are unknown.
- Collect passenger display name per seat and party size. Show fare breakdown, coach, seat and confirmation before committing. QR pass encodes an opaque demo booking reference. Keep a readable reference, route and seat available offline on the same device after first load.
- My Trip owns the current next action, ticket, service status and notifications. Cover access to station, entry, security, platform, coach, seat, boarding, travel and arrival. Offer parking/taxi, facilities and accessibility services on the station map and in a list. Real device location optional. Clearly differentiate device, chosen landmark and simulated train positions.
- A shared service event updates route, gate/platform, notifications, ticket's live details, voice answers and time to spare. Board using explicit “I’m on board” or a simulated boarding scan. Journey Mode auto-opens on the boarding event and persists across refresh. At arrival show exit, pickup and next leg.
- Deliver a screen-reader-first Voice guide. Handle current trip questions and one-turn follow-ups. Keep semantic form and list alternatives operable with keyboard and screen reader when audio input/output are unavailable. Detailed dialogue and checks in design.md.
- Demo controls live in a separate drawer labelled Demo controls. Fixed clock, delay, platform change, reverse formation, close lift, advance to boarding/arrival, reset sample. Expose controls only in demo mode. Never silently modify a real itinerary.

## Confirmed train-type controls · priority 0
Place a labelled three-option service selector on the initial search and results, default Bullet only. “Regular rail only” accepts only regular rail legs. “Both” includes bullet, regular and feasible mixed rail journeys. “Bullet only” accepts only high-speed rail legs. Walking and feeder buses have independent controls and do not change a rail leg's class. Suppress duplicates and enforce dated interchanges and station-specific minimum transfer time. Keep the PS1 judging journey in Bullet only. Regular and mixed journeys are a supplemental planning sandbox. Run real filters on sample inventory. Regular-rail connectors show their own per-leg coverage; never issue a purported IRCTC booking. Implement a timetable/availability adapter interface for a future authorized provider. No credentials or provider contract supplied.

## Priority 1 · deepen after core gates
Segment-aware split seats with explicit acceptance and atomic holds under sample rules. Search adjacent dates, optional relatives' overnight stop, nearby feeder services, family seating and wider paths. Show the concession that unlocked each result. Leave-by planning includes a feasible earlier bus. Book for someone else; share only a revocable pickup view. Optional photo/Street View entrance preview if coverage and access pass. Expand Hindi query and spoken string coverage together. Keep the main flow accessible even if optional speech recognition is unavailable.

## Later
Exact live operator formation/door position, official inventory or payment, verified indoor positioning, additional cities and flight bands, offline speech recognition, elaborate 3D camera animation and walkthrough video. Current release uses data-backed coach/seat diagrams, labelled simulated station plans and reduced-motion transitions. Unknown formation yields “Boarding zone unconfirmed”. A GPS coordinate alone cannot establish a coach door or a seat.

## Success evidence
Measure whether a newcomer can find a train, confirm the intended seat and find the revised boarding zone without project-team help. Capture completion, elapsed time and wrong-zone selections with consent. Run a keyboard-only journey and manual screen-reader session when available. Report observed results; distinguish an automated check, a manual test and a test still awaiting a person.
